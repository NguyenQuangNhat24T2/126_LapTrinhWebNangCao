using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using GrowViet.Data;
using GrowViet.Models;
using GrowViet.DTOs;
using GrowViet.Helpers;
using System.Security.Claims;

namespace GrowViet.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class OrdersController : ControllerBase
    {
        private readonly GrowVietDbContext _context;
        public OrdersController(GrowVietDbContext context) { _context = context; }

        [HttpPost]
        public async Task<IActionResult> CreateOrder(CreateOrderDto dto)
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userIdStr == null) return Unauthorized(new { message = "Vui lòng đăng nhập lại." });
            int userId = int.Parse(userIdStr);

            // Kiểm tra danh sách món hợp lệ trước khi tạo đơn
            var details = dto.Details ?? dto.Items ?? new List<CreateOrderDetailDto>();
            if (details == null || !details.Any())
            {
                return BadRequest(new { message = "Giỏ hàng trống, không thể tạo đơn!" });
            }

            var foodIds = details.Select(d => d.FoodId).Distinct().ToList();
            var foods = await _context.Foods.Where(f => foodIds.Contains(f.Id)).ToDictionaryAsync(f => f.Id);

            decimal totalAmount = 0;
            var validDetails = new List<OrderDetail>();
            foreach (var item in details)
            {
                if (foods.TryGetValue(item.FoodId, out var food) && item.Quantity > 0)
                {
                    var subTotal = item.Quantity * food.Price;
                    totalAmount += subTotal;
                    validDetails.Add(new OrderDetail
                    {
                        FoodId = food.Id,
                        Quantity = item.Quantity,
                        UnitPrice = food.Price,
                        SubTotal = subTotal
                    });
                }
            }

            if (!validDetails.Any() || totalAmount <= 0)
            {
                return BadRequest(new { message = "Giỏ hàng trống, không thể tạo đơn!" });
            }

            var user = await _context.Users.FindAsync(userId);

            // Xử lý địa chỉ nhận hàng & cập nhật địa chỉ mặc định của người dùng
            int? deliveryAddressId = dto.DeliveryAddressId;
            if ((!string.IsNullOrWhiteSpace(dto.Street) || !string.IsNullOrWhiteSpace(dto.ShippingAddress)) && dto.OrderType != "Takeaway")
            {
                string streetToSave;
                string wardToSave;
                string districtToSave;
                string cityToSave;

                if (!string.IsNullOrWhiteSpace(dto.Street))
                {
                    streetToSave = AddressHelper.SanitizeStreet(dto.Street);
                    wardToSave = AddressHelper.CleanPart(dto.Ward);
                    districtToSave = AddressHelper.CleanPart(dto.District);
                    cityToSave = string.IsNullOrWhiteSpace(dto.City) ? "Đà Nẵng" : AddressHelper.CleanPart(dto.City);
                }
                else
                {
                    AddressHelper.ParseAddress(dto.ShippingAddress, out streetToSave, out wardToSave, out districtToSave, out cityToSave);
                }

                var shouldSaveDefault = dto.SaveAsDefault ?? true;

                var existingAddr = await _context.Addresses
                    .Where(a => a.UserId == userId)
                    .OrderByDescending(a => a.IsDefault)
                    .FirstOrDefaultAsync();

                if (existingAddr != null)
                {
                    deliveryAddressId = existingAddr.Id;
                    if (shouldSaveDefault)
                    {
                        existingAddr.Street = streetToSave;
                        existingAddr.Ward = wardToSave;
                        existingAddr.District = districtToSave;
                        existingAddr.City = cityToSave;
                        existingAddr.IsDefault = true;
                        _context.Addresses.Update(existingAddr);
                    }
                }
                else
                {
                    var newAddress = new Address
                    {
                        UserId = userId,
                        Street = streetToSave,
                        Ward = wardToSave,
                        District = districtToSave,
                        City = cityToSave,
                        IsDefault = shouldSaveDefault
                    };
                    _context.Addresses.Add(newAddress);
                    await _context.SaveChangesAsync();
                    deliveryAddressId = newAddress.Id;
                }
            }

            // Cập nhật số điện thoại người dùng nếu chưa có
            if (user != null && !string.IsNullOrWhiteSpace(dto.ReceiverPhone) && string.IsNullOrWhiteSpace(user.Phone))
            {
                user.Phone = dto.ReceiverPhone.Trim();
                user.UpdatedAt = DateTime.UtcNow;
            }

            // Bước 1: Khách đặt món -> Trạng thái khởi tạo luôn là "Pending" (Chờ xác nhận / Chờ Shipper nhận)
            var order = new Order {
                UserId = userId,
                OrderType = string.IsNullOrWhiteSpace(dto.OrderType) ? "Delivery" : dto.OrderType,
                Note = dto.Note ?? "",
                DeliveryAddressId = deliveryAddressId,
                TableReservationId = dto.TableReservationId,
                PaymentStatus = (dto.PaymentMethod == "VietQR" || dto.PaymentMethod == "VNPay") ? "Paid" : "Pending",
                OrderStatus = "Pending",
                TotalAmount = totalAmount,
                CreatedAt = DateTime.UtcNow,
                OrderDate = DateTime.UtcNow
            };
            _context.Orders.Add(order);
            await _context.SaveChangesAsync();

            foreach (var od in validDetails)
            {
                od.OrderId = order.Id;
                _context.OrderDetails.Add(od);
            }
            await _context.SaveChangesAsync();

            // Nếu là đơn giao hàng, tạo lịch giao hàng DeliverySchedule để Shipper có thể nhận đơn
            if (order.OrderType != "Takeaway" && order.OrderType != "DineIn")
            {
                var schedule = new DeliverySchedule
                {
                    OrderId = order.Id,
                    DeliveryDate = DateTime.UtcNow.Date,
                    DeliveryTime = DateTime.UtcNow.TimeOfDay,
                    Status = "Pending",
                    DeliveryStaffId = null,
                    Note = order.Note
                };
                _context.DeliverySchedules.Add(schedule);
                await _context.SaveChangesAsync();
            }

            return Ok(new { 
                success = true,
                orderId = order.Id, 
                totalAmount = order.TotalAmount,
                message = "Đặt hàng thành công!"
            });
        }
        
        [HttpGet]
        [HttpGet("my-orders")]
        public async Task<IActionResult> GetOrders()
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userIdStr == null) return Unauthorized(new { message = "Vui lòng đăng nhập lại." });
            int userId = int.Parse(userIdStr);
            
            // Luôn include OrderDetails và Food, đồng thời loại trừ triệt để đơn hàng rỗng (TotalAmount <= 0 hoặc không có món)
            var orders = await _context.Orders
                .Include(o => o.OrderDetails)
                    .ThenInclude(od => od.Food)
                .Where(o => o.UserId == userId && o.TotalAmount > 0 && o.OrderDetails.Any())
                .OrderByDescending(o => o.CreatedAt)
                .ToListAsync();

            var addressIds = orders.Where(o => o.DeliveryAddressId.HasValue).Select(o => o.DeliveryAddressId!.Value).Distinct().ToList();
            var addresses = await _context.Addresses.Where(a => addressIds.Contains(a.Id)).ToDictionaryAsync(a => a.Id);

            var result = orders.Select(o =>
            {
                string addressStr = "";
                if (o.DeliveryAddressId.HasValue && addresses.TryGetValue(o.DeliveryAddressId.Value, out var addr))
                {
                    addressStr = AddressHelper.FormatCleanAddress(addr);
                }

                var items = o.OrderDetails.Select(od => new
                {
                    od.Id,
                    od.FoodId,
                    FoodName = od.Food != null ? od.Food.Name : $"Món ăn #{od.FoodId}",
                    ImageUrl = od.Food?.ImageUrl ?? "",
                    Calories = od.Food?.Calories ?? 350,
                    Protein = od.Food?.Protein ?? 25,
                    Carbs = od.Food?.Carbs ?? 35,
                    Fat = od.Food?.Fat ?? 10,
                    od.Quantity,
                    od.UnitPrice,
                    od.SubTotal
                }).ToList();

                int totalCalories = (int)Math.Round(items.Sum(i => i.Calories * i.Quantity));

                return new
                {
                    o.Id,
                    o.UserId,
                    OrderCode = $"#DH{o.Id:D5}",
                    o.OrderType,
                    o.OrderDate,
                    o.ScheduledTime,
                    o.TotalAmount,
                    o.PaymentStatus,
                    o.OrderStatus,
                    o.Note,
                    o.CreatedAt,
                    o.UpdatedAt,
                    DeliveryAddress = addressStr,
                    TotalCalories = totalCalories,
                    Items = items
                };
            });

            return Ok(result);
        }

        [HttpGet("all")]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> GetAllOrders()
        {
            var rawOrders = await _context.Orders
                .Include(o => o.User)
                .Include(o => o.OrderDetails).ThenInclude(od => od.Food)
                .OrderByDescending(o => o.CreatedAt)
                .ToListAsync();

            var addrIds = rawOrders.Where(o => o.DeliveryAddressId.HasValue).Select(o => o.DeliveryAddressId!.Value).Distinct().ToList();
            var addrDict = await _context.Addresses.Where(a => addrIds.Contains(a.Id)).ToDictionaryAsync(a => a.Id);

            var schedules = await _context.DeliverySchedules.ToListAsync();
            var staffIds = schedules.Where(s => s.DeliveryStaffId.HasValue).Select(s => s.DeliveryStaffId!.Value).Distinct().ToList();
            var staffDict = await _context.Users.Where(u => staffIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.FullName);

            var orders = rawOrders.Select(o => {
                string formattedAddr = (o.DeliveryAddressId.HasValue && addrDict.TryGetValue(o.DeliveryAddressId.Value, out var addr))
                    ? AddressHelper.FormatCleanAddress(addr)
                    : (o.Note != null && o.Note.Contains("Địa chỉ:") ? o.Note : "Hải Châu, Đà Nẵng");

                var items = o.OrderDetails?.Select(od => new {
                    od.FoodId,
                    FoodName = od.Food?.Name ?? "Món EatClean NutriBite",
                    od.Quantity,
                    od.UnitPrice,
                    Calories = od.Food?.Calories ?? 450
                }).ToList();

                var totalKcal = o.OrderDetails?.Sum(od => (od.Food?.Calories ?? 450) * od.Quantity) ?? 520;

                var schedule = schedules.FirstOrDefault(s => s.OrderId == o.Id);
                string shipperName = (schedule != null && schedule.DeliveryStaffId.HasValue && staffDict.TryGetValue(schedule.DeliveryStaffId.Value, out var sName))
                    ? sName
                    : "Nguyễn Văn Hải (43-C1 882.19)";

                return new {
                    o.Id,
                    o.UserId,
                    CustomerName = o.User?.FullName ?? "Khách hàng NutriBite",
                    CustomerPhone = o.User?.Phone ?? "0705 956 765",
                    CustomerEmail = o.User?.Email,
                    Address = formattedAddr,
                    o.OrderType,
                    o.TotalAmount,
                    o.OrderStatus,
                    o.PaymentStatus,
                    PaymentMethod = o.PaymentStatus == "Paid" ? "Chuyển khoản QR (VNPay)" : "Tiền mặt (COD)",
                    Items = items,
                    TotalKcal = totalKcal,
                    ShipperName = shipperName,
                    o.Note,
                    OrderDate = o.CreatedAt
                };
            });

            return Ok(orders);
        }

        [HttpPut("{id}/assign-shipper")]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> AssignShipper(int id, [FromBody] AssignShipperDto dto)
        {
            var schedule = await _context.DeliverySchedules.FirstOrDefaultAsync(s => s.OrderId == id);
            if (schedule == null)
            {
                schedule = new DeliverySchedule
                {
                    OrderId = id,
                    DeliveryDate = DateTime.UtcNow.Date,
                    DeliveryTime = DateTime.UtcNow.TimeOfDay,
                    Status = "Assigned",
                    DeliveryStaffId = dto.ShipperId,
                    Note = $"Chỉ định tài xế: {dto.ShipperName}"
                };
                _context.DeliverySchedules.Add(schedule);
            }
            else
            {
                schedule.DeliveryStaffId = dto.ShipperId;
                schedule.Note = $"Chỉ định tài xế: {dto.ShipperName}";
            }
            await _context.SaveChangesAsync();
            return Ok(new { success = true, message = $"Đã chỉ định tài xế {dto.ShipperName} thành công" });
        }

        [HttpPut("{id}/cancel")]
        public async Task<IActionResult> CancelOrder(int id)
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userIdStr == null) return Unauthorized(new { message = "Vui lòng đăng nhập lại." });
            int userId = int.Parse(userIdStr);

            var order = await _context.Orders.FirstOrDefaultAsync(o => o.Id == id && o.UserId == userId);
            if (order == null) return NotFound(new { message = "Không tìm thấy đơn hàng!" });

            var currentStatus = (order.OrderStatus ?? "").ToLower();
            if (currentStatus != "pending")
            {
                return BadRequest(new { message = "Chỉ có thể hủy đơn hàng khi đang ở trạng thái 'Chờ xác nhận'!" });
            }

            order.OrderStatus = "Cancelled";
            order.UpdatedAt = DateTime.UtcNow;

            var schedule = await _context.DeliverySchedules.FirstOrDefaultAsync(ds => ds.OrderId == id);
            if (schedule != null)
            {
                schedule.Status = "Cancelled";
            }

            await _context.SaveChangesAsync();
            return Ok(new { success = true, message = "Đã hủy đơn hàng thành công!" });
        }

        [HttpPut("{id}/status")]
        [Authorize(Roles = "Admin,Manager,KitchenStaff,DeliveryStaff")]
        public async Task<IActionResult> UpdateOrderStatus(int id, [FromBody] string newStatus)
        {
            var order = await _context.Orders.FindAsync(id);
            if (order == null) return NotFound();

            order.OrderStatus = newStatus;
            order.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
            return Ok(new { message = "Cập nhật trạng thái thành công" });
        }
    }
}
