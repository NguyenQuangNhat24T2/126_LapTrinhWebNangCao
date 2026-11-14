using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using GrowViet.Data;
using GrowViet.Models;
using GrowViet.Helpers;
using System.Security.Claims;

namespace GrowViet.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = "DeliveryStaff,Admin,Manager")]
    public class DeliveryController : ControllerBase
    {
        private readonly GrowVietDbContext _context;
        public DeliveryController(GrowVietDbContext context) { _context = context; }

        [HttpGet("schedules")]
        public async Task<IActionResult> GetMySchedules()
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userIdStr == null) return Unauthorized();
            int userId = int.Parse(userIdStr);

            // Tự động đồng bộ DeliverySchedule cho các đơn hàng giao đang có nhưng chưa có bản ghi schedule
            var pendingDeliveryOrders = await _context.Orders
                .Where(o => (o.OrderType == "Delivery" || string.IsNullOrEmpty(o.OrderType)) &&
                            o.TotalAmount > 0 &&
                            o.OrderStatus != "Cancelled" &&
                            !_context.DeliverySchedules.Any(ds => ds.OrderId == o.Id))
                .ToListAsync();

            if (pendingDeliveryOrders.Any())
            {
                foreach (var o in pendingDeliveryOrders)
                {
                    _context.DeliverySchedules.Add(new DeliverySchedule
                    {
                        OrderId = o.Id,
                        DeliveryDate = o.OrderDate.Date,
                        DeliveryTime = o.OrderDate.TimeOfDay,
                        Status = o.OrderStatus,
                        DeliveryStaffId = null,
                        Note = o.Note
                    });
                }
                await _context.SaveChangesAsync();
            }

            // Hiển thị các đơn mà Shipper đã nhận HOẶC các đơn chưa có ai nhận (DeliveryStaffId == null và Order chưa hủy/hoàn thành)
            var rawSchedules = await _context.DeliverySchedules
                .Include(ds => ds.Order).ThenInclude(o => o.User)
                .Include(ds => ds.Order).ThenInclude(o => o.OrderDetails).ThenInclude(od => od.Food)
                .Where(ds => ds.DeliveryStaffId == userId || 
                            (ds.DeliveryStaffId == null && ds.Order.OrderStatus != "Cancelled" && ds.Order.OrderStatus != "Completed") ||
                            User.IsInRole("Admin") || User.IsInRole("Manager"))
                .OrderByDescending(ds => ds.Order.CreatedAt)
                .Select(ds => new {
                    ds.Id,
                    ds.OrderId,
                    CustomerName = ds.Order.User.FullName,
                    Phone = ds.Order.User.Phone,
                    DeliveryAddressId = ds.Order.DeliveryAddressId,
                    DeliveryTime = ds.DeliveryDate.ToString("yyyy-MM-dd") + " " + ds.DeliveryTime.ToString(@"hh\:mm"),
                    ds.Status,
                    ds.DeliveryStaffId,
                    IsClaimedByMe = ds.DeliveryStaffId == userId,
                    IsUnassigned = ds.DeliveryStaffId == null,
                    OrderStatus = ds.Order.OrderStatus,
                    TotalAmount = ds.Order.TotalAmount,
                    PaymentStatus = ds.Order.PaymentStatus,
                    ds.Note,
                    Details = ds.Order.OrderDetails.Select(od => new { od.Food.Name, od.Quantity, Price = od.UnitPrice })
                })
                .ToListAsync();

            var addrIds = rawSchedules.Where(s => s.DeliveryAddressId.HasValue).Select(s => s.DeliveryAddressId!.Value).Distinct().ToList();
            var addrDict = await _context.Addresses.Where(a => addrIds.Contains(a.Id)).ToDictionaryAsync(a => a.Id);

            var schedules = rawSchedules.Select(s => new {
                s.Id,
                s.OrderId,
                s.CustomerName,
                s.Phone,
                Address = (s.DeliveryAddressId.HasValue && addrDict.TryGetValue(s.DeliveryAddressId.Value, out var addr))
                    ? AddressHelper.FormatCleanAddress(addr)
                    : "",
                s.DeliveryTime,
                s.Status,
                s.DeliveryStaffId,
                s.IsClaimedByMe,
                s.IsUnassigned,
                s.OrderStatus,
                s.TotalAmount,
                s.PaymentStatus,
                s.Note,
                s.Details
            }).ToList();

            return Ok(schedules);
        }

        [HttpPost("schedules/{id}/claim")]
        [HttpPut("schedules/{id}/claim")]
        public async Task<IActionResult> ClaimOrder(int id)
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userIdStr == null) return Unauthorized();
            int userId = int.Parse(userIdStr);

            var schedule = await _context.DeliverySchedules.Include(ds => ds.Order).FirstOrDefaultAsync(ds => ds.Id == id);
            if (schedule == null) return NotFound(new { message = "Không tìm thấy lịch giao hàng." });

            if (schedule.DeliveryStaffId != null && schedule.DeliveryStaffId != userId)
            {
                return BadRequest(new { message = "Đơn hàng này đã có Shipper khác nhận!" });
            }

            // Bước 2: Shipper nhận đơn -> Tự động chuyển trạng thái Order sang "Cooking" (Đang chế biến - Bếp đang nấu)
            schedule.DeliveryStaffId = userId;
            schedule.Status = "Đã nhận";
            schedule.Order.OrderStatus = "Cooking";
            schedule.Order.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            return Ok(new { success = true, message = "Nhận đơn giao thành công! Đơn hàng đã được chuyển sang Bếp nấu." });
        }

        [HttpPut("schedules/{id}/status")]
        public async Task<IActionResult> UpdateScheduleStatus(int id, [FromBody] string status)
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userIdStr == null) return Unauthorized();
            int userId = int.Parse(userIdStr);

            var schedule = await _context.DeliverySchedules.Include(ds => ds.Order).FirstOrDefaultAsync(ds => ds.Id == id);
            if (schedule == null) return NotFound();

            // Allow managers/admins to bypass assignment check, but restrict normal delivery staff
            if (schedule.DeliveryStaffId != userId && !User.IsInRole("Admin") && !User.IsInRole("Manager"))
            {
                return Forbid();
            }

            schedule.Status = status;
            
            // Đồng bộ trạng thái đơn hàng Order
            if (status == "Đã giao" || status == "Completed")
            {
                // Bước 4: Shipper giao thành công -> OrderStatus = "Completed", PaymentStatus = "Paid"
                schedule.Order.OrderStatus = "Completed";
                schedule.Order.PaymentStatus = "Paid";
                schedule.Order.UpdatedAt = DateTime.UtcNow;
            }
            else if (status == "Đang giao" || status == "Delivering")
            {
                // Bước 3: Shipper lấy món & bắt đầu giao -> OrderStatus = "Delivering"
                schedule.Order.OrderStatus = "Delivering";
                schedule.Order.UpdatedAt = DateTime.UtcNow;
            }
            else if (status == "Đang lấy món" || status == "Cooking" || status == "Đã nhận")
            {
                if (schedule.Order.OrderStatus == "Pending")
                {
                    schedule.Order.OrderStatus = "Cooking";
                    schedule.Order.UpdatedAt = DateTime.UtcNow;
                }
            }
            else if (status == "Giao thất bại" || status == "Cancelled")
            {
                schedule.Order.OrderStatus = "Cancelled";
                schedule.Order.UpdatedAt = DateTime.UtcNow;
            }
            
            await _context.SaveChangesAsync();
            return Ok(new { message = "Cập nhật thành công" });
        }

        [HttpGet("subscriptions")]
        public async Task<IActionResult> GetMealSubscriptions()
        {
            var rawSubscriptions = await _context.Orders
                .Include(o => o.User)
                .Include(o => o.OrderDetails).ThenInclude(od => od.Food)
                .Where(o => (o.OrderType == "Subscription" || (o.Note != null && o.Note.Contains("[GÓI ĂN:"))) && o.OrderStatus != "Cancelled")
                .OrderByDescending(o => o.CreatedAt)
                .Select(o => new {
                    o.Id,
                    CustomerName = o.User.FullName,
                    Phone = o.User.Phone,
                    DeliveryAddressId = o.DeliveryAddressId,
                    o.Note,
                    o.OrderStatus,
                    o.PaymentStatus,
                    o.TotalAmount,
                    CreatedAt = o.CreatedAt
                })
                .ToListAsync();

            var subAddrIds = rawSubscriptions.Where(s => s.DeliveryAddressId.HasValue).Select(s => s.DeliveryAddressId!.Value).Distinct().ToList();
            var subAddrDict = await _context.Addresses.Where(a => subAddrIds.Contains(a.Id)).ToDictionaryAsync(a => a.Id);

            var subscriptions = rawSubscriptions.Select(o => new {
                o.Id,
                o.CustomerName,
                o.Phone,
                Address = (o.DeliveryAddressId.HasValue && subAddrDict.TryGetValue(o.DeliveryAddressId.Value, out var addr))
                    ? AddressHelper.FormatCleanAddress(addr)
                    : "",
                o.Note,
                o.OrderStatus,
                o.PaymentStatus,
                o.TotalAmount,
                CreatedAt = o.CreatedAt
            }).ToList();

            return Ok(subscriptions);
        }
    }
}
