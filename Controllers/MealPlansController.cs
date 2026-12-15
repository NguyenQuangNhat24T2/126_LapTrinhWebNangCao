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
    public class MealPlansController : ControllerBase
    {
        private readonly GrowVietDbContext _context;
        public MealPlansController(GrowVietDbContext context) { _context = context; }

        [HttpGet]
        public async Task<IActionResult> GetMealPlans()
        {
            var plans = await _context.MealPlans.Select(p => new MealPlanDto {
                Id = p.Id, Name = p.Name, Description = p.Description, Goal = p.Goal,
                DurationDays = p.DurationDays, MealsPerDay = p.MealsPerDay, CaloriesPerDay = p.CaloriesPerDay,
                Price = p.Price, ImageUrl = p.ImageUrl, IsActive = p.IsActive
            }).ToListAsync();
            return Ok(plans);
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> GetMealPlan(int id)
        {
            var p = await _context.MealPlans.FindAsync(id);
            if (p == null) return NotFound();

            var dto = new MealPlanDto {
                Id = p.Id, Name = p.Name, Description = p.Description, Goal = p.Goal,
                DurationDays = p.DurationDays, MealsPerDay = p.MealsPerDay, CaloriesPerDay = p.CaloriesPerDay,
                Price = p.Price, ImageUrl = p.ImageUrl, IsActive = p.IsActive
            };
            return Ok(dto);
        }

        [HttpPost]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> CreateMealPlan(CreateMealPlanDto dto)
        {
            var mp = new MealPlan {
                Name = dto.Name, Description = dto.Description, Goal = dto.Goal,
                DurationDays = dto.DurationDays, MealsPerDay = dto.MealsPerDay, CaloriesPerDay = dto.CaloriesPerDay,
                Price = dto.Price, ImageUrl = dto.ImageUrl
            };
            _context.MealPlans.Add(mp);
            await _context.SaveChangesAsync();

            if (dto.FoodIds != null) {
                foreach(var fid in dto.FoodIds) {
                    _context.MealPlanFoods.Add(new MealPlanFood { MealPlanId = mp.Id, FoodId = fid });
                }
                await _context.SaveChangesAsync();
            }
            return Ok(mp);
        }

        [HttpPost("subscribe")]
        [Authorize]
        public async Task<IActionResult> SubscribeMealPlan([FromBody] SubscribeMealPlanDto dto)
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userIdStr == null) return Unauthorized(new { message = "Vui lòng đăng nhập lại." });
            int userId = int.Parse(userIdStr);

            if (dto.TotalPrice <= 0)
            {
                return BadRequest(new { message = "Giá trị gói ăn không hợp lệ!" });
            }

            // Lấy món ăn đại diện để gán vào OrderDetail
            var sampleFood = await _context.Foods.FirstOrDefaultAsync() 
                             ?? new Food { Name = dto.PlanName ?? "Gói ăn dinh dưỡng", Price = dto.TotalPrice, Calories = 2000, Protein = 100, Carbs = 150, Fat = 40, Description = "Gói ăn dinh dưỡng khoa học" };
            if (sampleFood.Id == 0)
            {
                _context.Foods.Add(sampleFood);
                await _context.SaveChangesAsync();
            }

            int? deliveryAddressId = null;
            if (!string.IsNullOrWhiteSpace(dto.DeliveryAddress))
            {
                AddressHelper.ParseAddress(dto.DeliveryAddress, out var street, out var ward, out var district, out var city);
                var address = await _context.Addresses.FirstOrDefaultAsync(a => a.UserId == userId && a.IsDefault);
                if (address == null)
                {
                    address = new Address
                    {
                        UserId = userId,
                        Street = street,
                        Ward = ward,
                        District = district,
                        City = city,
                        IsDefault = true
                    };
                    _context.Addresses.Add(address);
                    await _context.SaveChangesAsync();
                }
                deliveryAddressId = address.Id;
            }

            var cleanDisplayAddr = deliveryAddressId.HasValue 
                ? AddressHelper.FormatCleanAddress(await _context.Addresses.FindAsync(deliveryAddressId.Value))
                : AddressHelper.FormatCleanAddress(dto.DeliveryAddress, "", "", "Đà Nẵng");

            var noteContent = $"[GÓI ĂN: {dto.PlanName} ({dto.DurationDays} ngày) | Từ {dto.StartDate:dd/MM/yyyy} đến {dto.EndDate:dd/MM/yyyy} | Sáng: {dto.BreakfastTime} | Trưa: {dto.LunchTime} | Tối: {dto.DinnerTime} | Người nhận: {dto.ReceiverName} ({dto.ReceiverPhone}) | ĐC: {cleanDisplayAddr} | PT: {dto.PaymentMethod}] {dto.Note}".Trim();

            var vnNow = TimeHelper.GetVietnamNow();
            var order = new Order
            {
                UserId = userId,
                OrderType = "Subscription",
                OrderDate = vnNow,
                ScheduledTime = dto.StartDate,
                DeliveryAddressId = deliveryAddressId,
                TotalAmount = dto.TotalPrice,
                PaymentStatus = "Pending",
                OrderStatus = "Cooking", // Bếp chuẩn bị thực đơn gói ăn
                Note = noteContent,
                CreatedAt = vnNow
            };

            _context.Orders.Add(order);
            await _context.SaveChangesAsync();

            var orderDetail = new OrderDetail
            {
                OrderId = order.Id,
                FoodId = sampleFood.Id,
                Quantity = dto.DurationDays,
                UnitPrice = dto.TotalPrice / Math.Max(1, dto.DurationDays),
                SubTotal = dto.TotalPrice
            };
            _context.OrderDetails.Add(orderDetail);
            await _context.SaveChangesAsync();

            var subscriptionData = new
            {
                subscriptionId = $"SUB-{order.Id:D5}",
                orderId = order.Id,
                userId = userId,
                planId = dto.PlanId,
                planName = dto.PlanName ?? "Gói ăn dinh dưỡng",
                durationDays = dto.DurationDays,
                kcalPerDay = dto.KcalPerDay,
                startDate = dto.StartDate.ToString("yyyy-MM-dd"),
                endDate = dto.EndDate.ToString("yyyy-MM-dd"),
                breakfastTime = dto.BreakfastTime,
                lunchTime = dto.LunchTime,
                dinnerTime = dto.DinnerTime,
                receiverName = dto.ReceiverName,
                receiverPhone = dto.ReceiverPhone,
                deliveryAddress = dto.DeliveryAddress,
                note = dto.Note,
                paymentMethod = dto.PaymentMethod,
                totalPrice = dto.TotalPrice,
                status = "Đang kích hoạt",
                createdAt = DateTime.UtcNow
            };

            return Ok(subscriptionData);
        }

        [HttpGet("my-subscriptions")]
        [Authorize]
        public async Task<IActionResult> GetMySubscriptions()
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userIdStr == null) return Unauthorized(new { message = "Vui lòng đăng nhập lại." });
            int userId = int.Parse(userIdStr);

            var orders = await _context.Orders
                .Where(o => o.UserId == userId && (o.OrderType == "Subscription" || o.Note.Contains("[GÓI ĂN:")))
                .OrderByDescending(o => o.CreatedAt)
                .ToListAsync();

            return Ok(orders);
        }
    }
}
