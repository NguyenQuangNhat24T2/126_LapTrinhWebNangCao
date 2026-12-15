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

            decimal subTotal = 0;
            var validDetails = new List<OrderDetail>();
            foreach (var item in details)
            {
                if (foods.TryGetValue(item.FoodId, out var food) && item.Quantity > 0)
                {
                    var itemSubTotal = item.Quantity * food.Price;
                    subTotal += itemSubTotal;
                    validDetails.Add(new OrderDetail
                    {
                        FoodId = food.Id,
                        Quantity = item.Quantity,
                        UnitPrice = food.Price,
                        SubTotal = itemSubTotal
                    });
                }
            }

            if (!validDetails.Any() || subTotal <= 0)
            {
                return BadRequest(new { message = "Giỏ hàng trống, không thể tạo đơn!" });
            }

            // Tính giảm giá (Voucher) trực tiếp từ bảng dbo.Promotions
            decimal shippingFee = 0;
            decimal discount = 0;
            var voucherCode = dto.VoucherCode?.Trim().ToUpperInvariant();
            string? appliedPromoCode = null;

            if (!string.IsNullOrEmpty(voucherCode))
            {
                var now = DateTime.UtcNow;
                var promo = await _context.Promotions
                    .AsNoTracking()
                    .FirstOrDefaultAsync(p => p.Code.ToUpper() == voucherCode);

                if (promo != null && promo.IsActive && now >= promo.StartDate && now <= promo.EndDate)
                {
                    appliedPromoCode = promo.Code;
                    if (promo.Code.Equals("FREESHIP", StringComparison.OrdinalIgnoreCase))
                    {
                        shippingFee = 0;
                        discount = 0;
                    }
                    else if (promo.DiscountPercent > 0 && promo.DiscountPercent <= 100)
                    {
                        discount = Math.Round(subTotal * (promo.DiscountPercent / 100m), 0);
                    }
                }
            }

            discount = Math.Max(0, Math.Min(discount, subTotal));
            decimal totalAmount = Math.Max(0, subTotal + shippingFee - discount);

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

            var finalNote = dto.Note ?? "";
            if (!string.IsNullOrEmpty(appliedPromoCode) && !finalNote.Contains("[VOUCHER:", StringComparison.OrdinalIgnoreCase))
            {
                var voucherTag = appliedPromoCode.Equals("FREESHIP", StringComparison.OrdinalIgnoreCase)
                    ? "[VOUCHER: FREESHIP (Miễn phí vận chuyển)]"
                    : $"[VOUCHER: {appliedPromoCode} (-{discount:N0}đ)]";
                finalNote = string.IsNullOrWhiteSpace(finalNote) ? voucherTag : $"{finalNote} - {voucherTag}";
            }

            // Bước 1: Khách đặt món -> Trạng thái khởi tạo luôn là "Pending" (Chờ xác nhận / Chờ Shipper nhận)
            var vnNow = TimeHelper.GetVietnamNow();
            var order = new Order {
                UserId = userId,
                OrderType = string.IsNullOrWhiteSpace(dto.OrderType) ? "Delivery" : dto.OrderType,
                Note = finalNote,
                DeliveryAddressId = deliveryAddressId,
                TableReservationId = dto.TableReservationId,
                PaymentStatus = (dto.PaymentMethod == "VietQR" || dto.PaymentMethod == "VNPay") ? "Paid" : "Pending",
                OrderStatus = "Pending",
                TotalAmount = totalAmount,
                CreatedAt = vnNow,
                OrderDate = vnNow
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
                    DeliveryDate = vnNow.Date,
                    DeliveryTime = vnNow.TimeOfDay,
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
                subTotal = subTotal,
                voucherCode = appliedPromoCode,
                discountAmount = discount,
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

            var orderIds = rawOrders.Select(o => o.Id).ToList();
            var paymentsDict = (await _context.Payments
                .Where(p => orderIds.Contains(p.OrderId))
                .OrderByDescending(p => p.Id)
                .ToListAsync())
                .GroupBy(p => p.OrderId)
                .ToDictionary(g => g.Key, g => g.First());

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

                bool isDineIn = string.Equals(o.OrderType, "DineIn", StringComparison.OrdinalIgnoreCase);
                bool isTakeaway = string.Equals(o.OrderType, "Takeaway", StringComparison.OrdinalIgnoreCase);

                string customerName;
                string customerPhone;
                string addressDisplay;
                string shipperName;

                if (isDineIn)
                {
                    var tableMatch = System.Text.RegularExpressions.Regex.Match(o.Note ?? "", @"\[BÀN\s+([^\]]+)\]", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                    string tableLabel = tableMatch.Success ? tableMatch.Groups[1].Value.Trim() : "Tại bàn";
                    customerName = $"Khách ăn tại bàn ({tableLabel})";
                    customerPhone = "Tại quán";
                    addressDisplay = $"🍽️ Ăn tại quán • {tableLabel}";
                    shipperName = "🏪 Phục vụ tại quán";
                }
                else if (isTakeaway)
                {
                    string takeawayName = "Khách mang về tại quầy";
                    if (!string.IsNullOrWhiteSpace(o.Note))
                    {
                        var m = System.Text.RegularExpressions.Regex.Match(o.Note, @"Mang về tại quầy\s*•\s*([^|]+)", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                        if (m.Success && !string.IsNullOrWhiteSpace(m.Groups[1].Value))
                            takeawayName = m.Groups[1].Value.Trim();
                    }
                    customerName = takeawayName;
                    customerPhone = "Tại quầy";
                    addressDisplay = "🛍️ Mang về tại quầy";
                    shipperName = "🛍️ Nhận tại quầy";
                }
                else
                {
                    customerName = o.User?.FullName ?? "Khách hàng NutriBite";
                    customerPhone = o.User?.Phone ?? "";
                    addressDisplay = formattedAddr;
                    shipperName = (schedule != null && schedule.DeliveryStaffId.HasValue && staffDict.TryGetValue(schedule.DeliveryStaffId.Value, out var sName))
                        ? sName
                        : "";
                }

                paymentsDict.TryGetValue(o.Id, out var payRec);
                string rawPayMethod = payRec?.PaymentMethod ?? "";
                string displayPaymentMethod;
                if (string.Equals(o.PaymentStatus, "Unpaid", StringComparison.OrdinalIgnoreCase))
                {
                    displayPaymentMethod = "⏳ Chưa thanh toán (Thanh toán sau tại quầy)";
                }
                else if (string.Equals(rawPayMethod, "Cash", StringComparison.OrdinalIgnoreCase) || rawPayMethod.Contains("Tiền mặt", StringComparison.OrdinalIgnoreCase))
                {
                    displayPaymentMethod = "💵 Tiền mặt";
                }
                else if (string.Equals(rawPayMethod, "QR", StringComparison.OrdinalIgnoreCase) || rawPayMethod.Contains("Chuyển khoản", StringComparison.OrdinalIgnoreCase) || rawPayMethod.Contains("VNPay", StringComparison.OrdinalIgnoreCase))
                {
                    displayPaymentMethod = "🏦 Chuyển khoản QR";
                }
                else if (string.Equals(o.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase))
                {
                    displayPaymentMethod = "🏦 Chuyển khoản QR";
                }
                else
                {
                    displayPaymentMethod = "💵 Tiền mặt (COD)";
                }

                return new {
                    o.Id,
                    o.UserId,
                    CustomerName = customerName,
                    CustomerPhone = customerPhone,
                    CustomerEmail = o.User?.Email,
                    Address = addressDisplay,
                    o.OrderType,
                    o.TotalAmount,
                    o.OrderStatus,
                    o.PaymentStatus,
                    PaymentMethod = displayPaymentMethod,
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
                var vnNowAssign = TimeHelper.GetVietnamNow();
                schedule = new DeliverySchedule
                {
                    OrderId = id,
                    DeliveryDate = vnNowAssign.Date,
                    DeliveryTime = vnNowAssign.TimeOfDay,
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
            order.UpdatedAt = TimeHelper.GetVietnamNow();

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
            order.UpdatedAt = TimeHelper.GetVietnamNow();
            await _context.SaveChangesAsync();
            return Ok(new { message = "Cập nhật trạng thái thành công" });
        }

        public class PosOrderItemDto
        {
            public int FoodId { get; set; }
            public int Quantity { get; set; }
        }

        public class PosOrderRequest
        {
            public int? TableId { get; set; }
            public string OrderType { get; set; } = "DineIn";
            public string? CustomerName { get; set; }
            public List<PosOrderItemDto> Items { get; set; } = new();
            public string? Note { get; set; }
            public string? PaymentMethod { get; set; }
            public bool IsPaidImmediately { get; set; } = false;
        }

        public class PosCheckoutRequest
        {
            public string PaymentMethod { get; set; } = "Cash";
        }

        private static string NormalizePosPaymentMethod(string? raw, bool isPaid)
        {
            if (!isPaid) return "Unpaid";
            var val = (raw ?? "").Trim();
            if (string.Equals(val, "QR", StringComparison.OrdinalIgnoreCase) || val.Contains("Chuyển khoản", StringComparison.OrdinalIgnoreCase))
                return "QR";
            if (string.Equals(val, "Cash", StringComparison.OrdinalIgnoreCase) || val.Contains("Tiền mặt", StringComparison.OrdinalIgnoreCase))
                return "Cash";
            return "Cash";
        }

        // POST /api/Orders/pos
        [HttpPost("pos")]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> CreateOrUpdatePosOrder([FromBody] PosOrderRequest req)
        {
            if (req.Items == null || req.Items.Count == 0 || req.Items.All(i => i.Quantity <= 0))
                return BadRequest(new { message = "Vui lòng chọn ít nhất 1 món ăn." });

            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            int userId = int.TryParse(userIdStr, out var uid) ? uid : 0;
            if (userId == 0 || !await _context.Users.AnyAsync(u => u.Id == userId))
            {
                userId = await _context.Users.Select(u => u.Id).FirstOrDefaultAsync();
            }

            var foodIds = req.Items.Where(i => i.Quantity > 0).Select(i => i.FoodId).Distinct().ToList();
            var foods = await _context.Foods.Where(f => foodIds.Contains(f.Id)).ToDictionaryAsync(f => f.Id);
            if (foods.Count == 0)
                return BadRequest(new { message = "Không tìm thấy món ăn hợp lệ." });

            var vnNow = TimeHelper.GetVietnamNow();
            string normalizedType = string.Equals(req.OrderType, "Takeaway", StringComparison.OrdinalIgnoreCase)
                ? "Takeaway"
                : "DineIn";

            Order? order = null;
            Table? table = null;

            if (normalizedType == "DineIn" && req.TableId.HasValue)
            {
                table = await _context.Tables.FindAsync(req.TableId.Value);
                if (table == null)
                    return NotFound(new { message = "Không tìm thấy bàn đã chọn." });

                var checkedInResIds = await _context.TableReservations
                    .Where(r => r.TableId == table.Id && r.Status == "CheckedIn")
                    .Select(r => r.Id)
                    .ToListAsync();

                var openDineInOrders = await _context.Orders
                    .Include(o => o.OrderDetails)
                    .Where(o => o.OrderType == "DineIn" && o.OrderStatus != "Completed" && o.OrderStatus != "Cancelled")
                    .OrderByDescending(o => o.CreatedAt)
                    .ToListAsync();

                order = openDineInOrders.FirstOrDefault(o =>
                    (o.TableReservationId.HasValue && checkedInResIds.Contains(o.TableReservationId.Value))
                    || (!string.IsNullOrEmpty(o.Note) && (
                        o.Note.Contains($"[BÀN {table.TableNumber}]", StringComparison.OrdinalIgnoreCase)
                        || o.Note.Contains($"[{table.TableNumber}]", StringComparison.OrdinalIgnoreCase)
                        || o.Note.Contains($"[TableId:{table.Id}]", StringComparison.OrdinalIgnoreCase)
                    )));

                if (order != null)
                {
                    // Cộng dồn món mới vào đơn đang mở của bàn
                    foreach (var item in req.Items.Where(i => i.Quantity > 0))
                    {
                        if (!foods.TryGetValue(item.FoodId, out var food)) continue;
                        var existingDetail = order.OrderDetails.FirstOrDefault(d => d.FoodId == item.FoodId);
                        if (existingDetail != null)
                        {
                            existingDetail.Quantity += item.Quantity;
                        }
                        else
                        {
                            order.OrderDetails.Add(new OrderDetail
                            {
                                FoodId = food.Id,
                                Quantity = item.Quantity,
                                UnitPrice = food.Price
                            });
                        }
                    }

                    order.TotalAmount = order.OrderDetails.Sum(d => d.Quantity * d.UnitPrice);
                    order.OrderStatus = "Preparing";
                    order.UpdatedAt = vnNow;
                    if (!string.IsNullOrWhiteSpace(req.Note))
                    {
                        order.Note = string.IsNullOrWhiteSpace(order.Note)
                            ? req.Note.Trim()
                            : $"{order.Note} | Thêm: {req.Note.Trim()}";
                    }
                }
            }

            if (order == null)
            {
                string noteText = normalizedType == "DineIn" && table != null
                    ? $"[BÀN {table.TableNumber}] [TableId:{table.Id}] Ăn tại quán • {table.TableNumber}"
                    : $"Mang về tại quầy" + (!string.IsNullOrWhiteSpace(req.CustomerName) ? $" • {req.CustomerName.Trim()}" : "");

                if (!string.IsNullOrWhiteSpace(req.Note))
                {
                    noteText += $" | Ghi chú: {req.Note.Trim()}";
                }

                int? linkedResId = null;
                if (table != null)
                {
                    var resList = await _context.TableReservations
                        .Where(r => r.TableId == table.Id && (r.Status == "Pending" || r.Status == "Confirmed" || r.Status == "Reserved" || r.Status == "CheckedIn"))
                        .ToListAsync();
                    foreach (var r in resList) r.Status = "CheckedIn";
                    linkedResId = resList.FirstOrDefault()?.Id;
                }

                order = new Order
                {
                    UserId = userId,
                    OrderType = normalizedType,
                    OrderDate = vnNow,
                    CreatedAt = vnNow,
                    UpdatedAt = vnNow,
                    TableReservationId = linkedResId,
                    OrderStatus = "Preparing",
                    PaymentStatus = req.IsPaidImmediately ? "Paid" : "Unpaid",
                    Note = noteText,
                    OrderDetails = new List<OrderDetail>()
                };

                foreach (var item in req.Items.Where(i => i.Quantity > 0))
                {
                    if (!foods.TryGetValue(item.FoodId, out var food)) continue;
                    order.OrderDetails.Add(new OrderDetail
                    {
                        FoodId = food.Id,
                        Quantity = item.Quantity,
                        UnitPrice = food.Price
                    });
                }

                order.TotalAmount = order.OrderDetails.Sum(d => d.Quantity * d.UnitPrice);
                _context.Orders.Add(order);
            }

            if (table != null)
            {
                table.Status = "Occupied";
                var mergedSubs = await _context.Tables.Where(t => t.MergedWithTableId == table.Id).ToListAsync();
                foreach (var sub in mergedSubs) sub.Status = "Occupied";
            }

            await _context.SaveChangesAsync();

            if (req.IsPaidImmediately)
            {
                string normalizedMethod = NormalizePosPaymentMethod(req.PaymentMethod, true);
                _context.Payments.Add(new Payment
                {
                    OrderId = order.Id,
                    Amount = order.TotalAmount,
                    PaymentMethod = normalizedMethod,
                    Status = "Paid",
                    CreatedAt = vnNow
                });
                await _context.SaveChangesAsync();
            }

            return Ok(new
            {
                id = order.Id,
                orderCode = $"#DH{order.Id:D5}",
                totalAmount = order.TotalAmount,
                orderStatus = order.OrderStatus,
                paymentStatus = order.PaymentStatus,
                paymentMethod = req.IsPaidImmediately ? NormalizePosPaymentMethod(req.PaymentMethod, true) : "Unpaid",
                message = normalizedType == "DineIn" && table != null
                    ? $"Đã gửi món cho {table.TableNumber} xuống Bếp KDS!"
                    : $"Đã tạo đơn mang về #DH{order.Id:D5} và chuyển xuống Bếp KDS!"
            });
        }

        // POST /api/Orders/pos-checkout/{orderId}
        [HttpPost("pos-checkout/{orderId}")]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> PosCheckout(int orderId, [FromBody] PosCheckoutRequest? req = null)
        {
            var order = await _context.Orders
                .Include(o => o.OrderDetails)
                .FirstOrDefaultAsync(o => o.Id == orderId);

            if (order == null)
                return NotFound(new { message = "Không tìm thấy đơn hàng để thanh toán." });

            var vnNow = TimeHelper.GetVietnamNow();
            string paymentMethod = NormalizePosPaymentMethod(req?.PaymentMethod, true);

            order.OrderStatus = "Completed";
            order.PaymentStatus = "Paid";
            order.UpdatedAt = vnNow;

            var existingPayment = await _context.Payments.FirstOrDefaultAsync(p => p.OrderId == order.Id);
            if (existingPayment != null)
            {
                existingPayment.Amount = order.TotalAmount;
                existingPayment.PaymentMethod = paymentMethod;
                existingPayment.Status = "Paid";
            }
            else
            {
                _context.Payments.Add(new Payment
                {
                    OrderId = order.Id,
                    Amount = order.TotalAmount,
                    PaymentMethod = paymentMethod,
                    Status = "Paid",
                    CreatedAt = vnNow
                });
            }

            if (string.Equals(order.OrderType, "DineIn", StringComparison.OrdinalIgnoreCase))
            {
                var allTables = await _context.Tables.ToListAsync();
                Table? mainTable = null;

                if (order.TableReservationId.HasValue)
                {
                    var res = await _context.TableReservations.FindAsync(order.TableReservationId.Value);
                    if (res != null)
                    {
                        res.Status = "Completed";
                        mainTable = allTables.FirstOrDefault(t => t.Id == res.TableId);
                    }
                }

                if (mainTable == null && !string.IsNullOrEmpty(order.Note))
                {
                    mainTable = allTables.FirstOrDefault(t =>
                        order.Note.Contains($"[TableId:{t.Id}]", StringComparison.OrdinalIgnoreCase)
                        || order.Note.Contains($"[BÀN {t.TableNumber}]", StringComparison.OrdinalIgnoreCase)
                        || order.Note.Contains($"[{t.TableNumber}]", StringComparison.OrdinalIgnoreCase));
                }

                if (mainTable != null)
                {
                    mainTable.Status = "Available";
                    var mergedSubs = allTables.Where(t => t.MergedWithTableId == mainTable.Id).ToList();
                    foreach (var sub in mergedSubs)
                    {
                        sub.MergedWithTableId = null;
                        sub.Status = "Available";
                    }

                    var checkedInRes = await _context.TableReservations
                        .Where(r => r.TableId == mainTable.Id && r.Status == "CheckedIn")
                        .ToListAsync();
                    foreach (var r in checkedInRes) r.Status = "Completed";
                }
            }

            await _context.SaveChangesAsync();

            return Ok(new
            {
                orderId = order.Id,
                orderCode = $"#DH{order.Id:D5}",
                totalAmount = order.TotalAmount,
                paymentMethod,
                message = $"Đã thanh toán #DH{order.Id:D5} ({order.TotalAmount:N0} đ) và trả bàn trống!"
            });
        }
    }
}
