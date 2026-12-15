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
    [Authorize(Roles = "KitchenStaff,Admin,Manager")]
    public class KitchenController : ControllerBase
    {
        private readonly GrowVietDbContext _context;
        public KitchenController(GrowVietDbContext context) { _context = context; }

        [HttpGet("orders")]
        public async Task<IActionResult> GetKitchenOrders()
        {
            var validStatuses = new[] { "Cooking", "Preparing", "Confirmed", "Ready", "Pending", "Delivering" };
            var rawOrders = await _context.Orders
                .Include(o => o.User)
                .Include(o => o.OrderDetails).ThenInclude(od => od.Food)
                .Where(o => validStatuses.Contains(o.OrderStatus) && o.TotalAmount > 0 && o.OrderDetails.Any())
                .OrderBy(o => o.OrderDate)
                .ToListAsync();

            var orderIds = rawOrders.Select(o => o.Id).ToList();
            var schedules = await _context.DeliverySchedules
                .Where(ds => orderIds.Contains(ds.OrderId))
                .ToListAsync();

            var staffIds = schedules.Where(s => s.DeliveryStaffId.HasValue).Select(s => s.DeliveryStaffId!.Value).Distinct().ToList();
            var staffDict = await _context.Users.Where(u => staffIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.FullName);

            var scheduleDict = schedules.GroupBy(s => s.OrderId).ToDictionary(g => g.Key, g => g.First());
            var paymentsDict = (await _context.Payments
                .Where(p => orderIds.Contains(p.OrderId))
                .OrderByDescending(p => p.Id)
                .ToListAsync())
                .GroupBy(p => p.OrderId)
                .ToDictionary(g => g.Key, g => g.First());

            var result = rawOrders.Select(o => {
                scheduleDict.TryGetValue(o.Id, out var ds);
                paymentsDict.TryGetValue(o.Id, out var payRec);
                string shipperName = null;
                if (ds != null && ds.DeliveryStaffId.HasValue && staffDict.TryGetValue(ds.DeliveryStaffId.Value, out var sName))
                {
                    shipperName = sName;
                }

                string paymentMethod = string.Equals(o.PaymentStatus, "Unpaid", StringComparison.OrdinalIgnoreCase)
                    ? "Unpaid"
                    : (payRec?.PaymentMethod ?? (string.Equals(o.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase) ? "QR" : "Unpaid"));

                string kdsCustomerName;
                string? kdsCustomerPhone;
                if (string.Equals(o.OrderType, "DineIn", StringComparison.OrdinalIgnoreCase))
                {
                    var tableMatch = System.Text.RegularExpressions.Regex.Match(o.Note ?? "", @"\[BÀN\s+([^\]]+)\]", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                    kdsCustomerName = tableMatch.Success ? $"Khách ăn tại bàn ({tableMatch.Groups[1].Value.Trim()})" : "Khách ăn tại bàn";
                    kdsCustomerPhone = null;
                }
                else if (string.Equals(o.OrderType, "Takeaway", StringComparison.OrdinalIgnoreCase))
                {
                    kdsCustomerName = "Khách mang về tại quầy";
                    if (!string.IsNullOrWhiteSpace(o.Note))
                    {
                        var m = System.Text.RegularExpressions.Regex.Match(o.Note, @"Mang về tại quầy\s*•\s*([^|]+)", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                        if (m.Success && !string.IsNullOrWhiteSpace(m.Groups[1].Value))
                            kdsCustomerName = m.Groups[1].Value.Trim();
                    }
                    kdsCustomerPhone = null;
                }
                else
                {
                    kdsCustomerName = o.User?.FullName ?? "Khách Hàng";
                    kdsCustomerPhone = o.User?.Phone;
                }

                return new {
                    o.Id,
                    CustomerName = kdsCustomerName,
                    CustomerPhone = kdsCustomerPhone,
                    o.OrderDate,
                    CreatedAt = o.CreatedAt,
                    o.OrderType,
                    o.OrderStatus,
                    o.PaymentStatus,
                    PaymentMethod = paymentMethod,
                    o.Note,
                    ShipperName = shipperName,
                    DeliveryScheduleStatus = ds?.Status,
                    Details = o.OrderDetails.Select(od => new {
                        od.FoodId,
                        Name = od.Food?.Name ?? "Món dinh dưỡng",
                        od.Quantity,
                        UnitPrice = od.UnitPrice,
                        Calories = od.Food?.Calories ?? 0,
                        Protein = od.Food?.Protein ?? 0,
                        Carbs = od.Food?.Carbs ?? 0,
                        Fat = od.Food?.Fat ?? 0,
                        Ingredients = od.Food?.Ingredients ?? "",
                        Allergens = od.Food?.Allergens ?? "",
                        ImageUrl = od.Food?.ImageUrl ?? ""
                    })
                };
            }).ToList();

            return Ok(result);
        }

        [HttpPut("orders/{id}/status")]
        public async Task<IActionResult> UpdateOrderStatus(int id, [FromBody] string status)
        {
            var order = await _context.Orders.FindAsync(id);
            if (order == null) return NotFound(new { message = "Không tìm thấy đơn hàng." });

            order.OrderStatus = status;
            order.UpdatedAt = TimeHelper.GetVietnamNow();

            var schedule = await _context.DeliverySchedules.FirstOrDefaultAsync(ds => ds.OrderId == id);
            if (schedule != null)
            {
                if (status == "Cooking")
                {
                    schedule.Status = "Bếp đang nấu";
                }
                else if (status == "Ready")
                {
                    schedule.Status = "Đang lấy món";
                }
            }

            await _context.SaveChangesAsync();
            return Ok(new { success = true, message = "Cập nhật thành công", status });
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
                    o.Note,
                    o.OrderStatus,
                    o.PaymentStatus,
                    o.TotalAmount,
                    CreatedAt = o.CreatedAt
                })
                .ToListAsync();

            return Ok(rawSubscriptions);
        }

        [HttpPut("foods/{id}/toggle-availability")]
        public async Task<IActionResult> ToggleFoodAvailability(int id)
        {
            var food = await _context.Foods.FindAsync(id);
            if (food == null) return NotFound(new { message = "Không tìm thấy món ăn." });
            food.IsAvailable = !food.IsAvailable;
            food.UpdatedAt = TimeHelper.GetVietnamNow();
            await _context.SaveChangesAsync();
            return Ok(new { success = true, isAvailable = food.IsAvailable });
        }
    }
}
