using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using GrowViet.Data;
using GrowViet.Helpers;

namespace GrowViet.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = "Admin,Manager")]
    public class StatsController : ControllerBase
    {
        private readonly GrowVietDbContext _context;

        public StatsController(GrowVietDbContext context)
        {
            _context = context;
        }

        [HttpGet("dashboard")]
        public async Task<IActionResult> GetDashboardStats()
        {
            var today = TimeHelper.GetVietnamNow().Date;
            var totalUsers = await _context.Users.CountAsync();
            var totalOrders = await _context.Orders.CountAsync();
            var todayOrders = await _context.Orders.CountAsync(o => o.CreatedAt >= today);
            var totalRevenue = await _context.Orders.Where(o => o.PaymentStatus == "Paid").SumAsync(o => (decimal?)o.TotalAmount) ?? 0;
            var totalFoods = await _context.Foods.CountAsync();
            var totalPlans = await _context.MealPlans.CountAsync();
            var prepOrders = await _context.Orders.CountAsync(o => o.OrderStatus == "Preparing" || o.OrderStatus == "Cooking");
            var deliveringOrders = await _context.Orders.CountAsync(o => o.OrderStatus == "Delivering");

            return Ok(new
            {
                totalUsers,
                totalOrders,
                todayOrders,
                totalRevenue,
                totalFoods,
                totalPlans,
                prepOrders,
                deliveringOrders
            });
        }

        [HttpGet("executive-dashboard")]
        [HttpGet("/api/Admin/dashboard-stats")]
        public async Task<IActionResult> GetExecutiveDashboard([FromQuery] string? timeframe = null, [FromQuery] string? range = null)
        {
            var now = TimeHelper.GetVietnamNow();
            var today = now.Date;
            var tf = (range ?? timeframe ?? "7days").Trim().ToLowerInvariant();
            if (tf != "today" && tf != "7days" && tf != "month") tf = "7days";

            DateTime startDate = tf == "today"
                ? today
                : (tf == "month" ? new DateTime(now.Year, now.Month, 1) : today.AddDays(-6));
            DateTime endDate = now;

            var allOrders = await _context.Orders.AsNoTracking().ToListAsync();
            static DateTime GetOrderTime(Models.Order o) => o.OrderDate != default ? o.OrderDate : o.CreatedAt;

            var filteredOrders = allOrders
                .Where(o => {
                    var t = GetOrderTime(o);
                    return t >= startDate && t <= endDate;
                })
                .ToList();

            var validOrders = filteredOrders.Where(o => o.OrderStatus != "Cancelled").ToList();

            // 1. Tổng Doanh Thu (Gross) thật trong khoảng [startDate, endDate]
            decimal totalRevenue = validOrders.Sum(o => o.TotalAmount);
            decimal subRevenue = validOrders
                .Where(o => o.OrderType == "Subscription" || (o.Note != null && o.Note.Contains("[GÓI ĂN:")))
                .Sum(o => o.TotalAmount);
            decimal singleRevenue = Math.Max(0m, totalRevenue - subRevenue);

            // 2. Hiệu Suất Đơn Hàng trong khoảng [startDate, endDate]
            int totalOrdersCount = filteredOrders.Count;
            int completedCount = filteredOrders.Count(o => o.OrderStatus == "Completed");
            int processingCount = filteredOrders.Count(o =>
                o.OrderStatus == "Pending" ||
                o.OrderStatus == "Confirmed" ||
                o.OrderStatus == "Preparing" ||
                o.OrderStatus == "Cooking" ||
                o.OrderStatus == "Ready" ||
                o.OrderStatus == "Delivering");
            int cancelledCount = filteredOrders.Count(o => o.OrderStatus == "Cancelled");

            double completedPct = totalOrdersCount > 0 ? Math.Round(completedCount * 100.0 / totalOrdersCount, 1) : 0.0;
            double processingPct = totalOrdersCount > 0 ? Math.Round(processingCount * 100.0 / totalOrdersCount, 1) : 0.0;
            double cancelledPct = totalOrdersCount > 0 ? Math.Max(0.0, Math.Round(100.0 - completedPct - processingPct, 1)) : 0.0;

            // 3. Gói Ăn Định Kỳ & AOV trong khoảng [startDate, endDate]
            int activeSubs = validOrders.Count(o => o.OrderType == "Subscription" || (o.Note != null && o.Note.Contains("[GÓI ĂN:")));
            decimal aovVal = validOrders.Count > 0 ? Math.Round(totalRevenue / validOrders.Count, 0) : 0m;

            // 4. Khách hàng thực (loại trừ Admin, Manager, KitchenStaff, DeliveryStaff)
            var staffRoles = new[] { "Admin", "Manager", "KitchenStaff", "DeliveryStaff" };
            var staffUserIds = await _context.UserRoles
                .Include(ur => ur.Role)
                .Where(ur => staffRoles.Contains(ur.Role.Name))
                .Select(ur => ur.UserId)
                .Distinct()
                .ToListAsync();

            int totalSystemCustomers = await _context.Users
                .CountAsync(u => !staffUserIds.Contains(u.Id));

            var activeCustomerIds = validOrders
                .Where(o => !staffUserIds.Contains(o.UserId))
                .Select(o => o.UserId)
                .Distinct()
                .ToList();
            int rangeCustomerCount = activeCustomerIds.Count;
            var allValidOrderCountsByUser = allOrders
                .Where(o => o.OrderStatus != "Cancelled" && !staffUserIds.Contains(o.UserId))
                .GroupBy(o => o.UserId)
                .ToDictionary(g => g.Key, g => g.Count());
            int repeatCustomers = activeCustomerIds.Count(uid => allValidOrderCountsByUser.TryGetValue(uid, out var cnt) && cnt >= 2);
            double repeatRate = rangeCustomerCount > 0 ? Math.Round(repeatCustomers * 100.0 / rangeCustomerCount, 1) : 0.0;

            // Điểm đánh giá trung bình thật từ dbo.Reviews
            var allReviewRatings = await _context.Reviews.AsNoTracking().Select(r => r.Rating).ToListAsync();
            int totalReviewsCount = allReviewRatings.Count;
            double avgRating = totalReviewsCount > 0 ? Math.Round(allReviewRatings.Average(), 1) : 5.0;
            int satisfactionPct = (int)Math.Round((avgRating / 5.0) * 100);

            // 5. Trạng thái vận hành thời gian thực
            int pendingShipper = allOrders.Count(o => o.OrderStatus == "Pending");
            int kitchenCooking = allOrders.Count(o =>
                o.OrderStatus == "Confirmed" ||
                o.OrderStatus == "Preparing" ||
                o.OrderStatus == "Cooking" ||
                o.OrderStatus == "Ready");
            int delivering = allOrders.Count(o => o.OrderStatus == "Delivering");

            // 6. Dữ liệu chuỗi thời gian thật (chartSeries)
            var labelsList = new List<string>();
            var revenueList = new List<decimal>();
            var orderCountList = new List<int>();

            if (tf == "today")
            {
                int[] slotHours = { 8, 10, 12, 14, 16, 18, 20, 22 };
                for (int i = 0; i < slotHours.Length; i++)
                {
                    int h = slotHours[i];
                    labelsList.Add($"{h:D2}:00");
                    bool IsInSlot(DateTime t)
                    {
                        if (i == 0) return t.Hour < 10;
                        if (i == slotHours.Length - 1) return t.Hour >= 22;
                        return t.Hour >= h && t.Hour < h + 2;
                    }
                    revenueList.Add(validOrders.Where(o => IsInSlot(GetOrderTime(o))).Sum(o => o.TotalAmount));
                    orderCountList.Add(filteredOrders.Count(o => IsInSlot(GetOrderTime(o))));
                }
            }
            else if (tf == "month")
            {
                int daysInMonth = DateTime.DaysInMonth(now.Year, now.Month);
                var weekRanges = new[]
                {
                    (Label: "Tuần 1 (01-07)", Start: 1, End: 7),
                    (Label: "Tuần 2 (08-14)", Start: 8, End: 14),
                    (Label: "Tuần 3 (15-21)", Start: 15, End: 21),
                    (Label: $"Tuần 4 (22-{daysInMonth:D2})", Start: 22, End: daysInMonth)
                };
                foreach (var w in weekRanges)
                {
                    labelsList.Add(w.Label);
                    revenueList.Add(validOrders.Where(o => GetOrderTime(o).Day >= w.Start && GetOrderTime(o).Day <= w.End).Sum(o => o.TotalAmount));
                    orderCountList.Add(filteredOrders.Count(o => GetOrderTime(o).Day >= w.Start && GetOrderTime(o).Day <= w.End));
                }
            }
            else
            {
                string[] dayNames = { "CN", "T2", "T3", "T4", "T5", "T6", "T7" };
                for (int i = 6; i >= 0; i--)
                {
                    var targetDate = today.AddDays(-i);
                    string dayLabel = i == 0 ? $"Hôm nay ({targetDate:dd/MM})" : $"{dayNames[(int)targetDate.DayOfWeek]} ({targetDate:dd/MM})";
                    labelsList.Add(dayLabel);
                    revenueList.Add(validOrders.Where(o => GetOrderTime(o).Date == targetDate).Sum(o => o.TotalAmount));
                    orderCountList.Add(filteredOrders.Count(o => GetOrderTime(o).Date == targetDate));
                }
            }

            // 7. Chi tiết món ăn trong khoảng thời gian lọc -> Top 5 & Cơ cấu mục tiêu dinh dưỡng (goalBreakdown)
            var validOrderIds = validOrders.Select(o => o.Id).ToList();
            var rangeDetails = await _context.OrderDetails
                .AsNoTracking()
                .Include(od => od.Food).ThenInclude(f => f.Category)
                .Where(od => validOrderIds.Contains(od.OrderId))
                .ToListAsync();

            int totalSoldInRange = rangeDetails.Sum(od => od.Quantity);

            var topFoods = rangeDetails
                .GroupBy(od => new
                {
                    od.FoodId,
                    Name = od.Food?.Name ?? $"Món #{od.FoodId}",
                    Category = od.Food?.Category?.Name ?? "EatClean",
                    ImageUrl = od.Food?.ImageUrl ?? "",
                    Price = od.Food?.Price ?? od.UnitPrice
                })
                .Select(g => new
                {
                    FoodId = g.Key.FoodId,
                    Name = g.Key.Name,
                    Category = g.Key.Category,
                    ImageUrl = g.Key.ImageUrl,
                    Price = g.Key.Price,
                    QuantitySold = g.Sum(od => od.Quantity),
                    TotalRevenue = g.Sum(od => od.SubTotal),
                    ContribPct = totalSoldInRange > 0 ? Math.Round(g.Sum(od => od.Quantity) * 100.0 / totalSoldInRange, 1) : 0.0
                })
                .OrderByDescending(x => x.QuantitySold)
                .Take(5)
                .ToList();

            // Phân loại cơ cấu mục tiêu dinh dưỡng từ dbo.OrderDetails thật
            int goalEatClean = 0, goalMuscle = 0, goalMaintain = 0, goalDetox = 0;
            foreach (var od in rangeDetails)
            {
                var cat = (od.Food?.Category?.Name ?? "").ToLowerInvariant();
                var fname = (od.Food?.Name ?? "").ToLowerInvariant();
                if (cat.Contains("giảm") || cat.Contains("eat") || fname.Contains("salad"))
                    goalEatClean += od.Quantity;
                else if (cat.Contains("tăng cơ") || cat.Contains("tăng cân") || fname.Contains("protein") || fname.Contains("bò") || fname.Contains("ức gà"))
                    goalMuscle += od.Quantity;
                else if (cat.Contains("uống") || cat.Contains("detox") || fname.Contains("sinh tố") || fname.Contains("nước ép"))
                    goalDetox += od.Quantity;
                else
                    goalMaintain += od.Quantity;
            }

            int totalGoalQty = goalEatClean + goalMuscle + goalMaintain + goalDetox;
            int[] goalData;
            if (totalGoalQty > 0)
            {
                int p1 = (int)Math.Round(goalEatClean * 100.0 / totalGoalQty);
                int p2 = (int)Math.Round(goalMuscle * 100.0 / totalGoalQty);
                int p3 = (int)Math.Round(goalMaintain * 100.0 / totalGoalQty);
                int p4 = Math.Max(0, 100 - p1 - p2 - p3);
                goalData = new[] { p1, p2, p3, p4 };
            }
            else
            {
                goalData = new[] { 0, 0, 0, 0 };
            }

            var chartSeries = new
            {
                labels = labelsList,
                revenues = revenueList,
                orderCounts = orderCountList
            };

            var goalBreakdown = new
            {
                labels = new[] { "🥗 Giảm mỡ - EatClean", "💪 Tăng cơ - High Protein", "⚖️ Duy trì vóc dáng", "🌿 Detox & Thuần chay" },
                data = goalData,
                colors = new[] { "#10B981", "#3B82F6", "#F59E0B", "#8B5CF6" }
            };

            return Ok(new
            {
                range = tf,
                totalRevenue = totalRevenue,
                singleOrderRevenue = singleRevenue,
                subscriptionRevenue = subRevenue,
                revenueGrowth = totalRevenue > 0 ? "Dữ liệu thực" : "Chưa phát sinh",
                totalOrders = totalOrdersCount,
                completedOrdersRate = $"{completedPct:0.0}%",
                completedPercent = completedPct,
                processingPercent = processingPct,
                cancelledPercent = cancelledPct,
                activeSubscriptions = activeSubs,
                retentionRate = $"{repeatRate:0.0}%",
                averageOrderValue = $"{aovVal:N0} đ",
                totalCustomers = totalSystemCustomers,
                periodCustomers = rangeCustomerCount,
                totalReviews = totalReviewsCount,
                customerSatisfaction = $"{avgRating:0.0}/5.0",
                customerSatisfactionPercent = $"{satisfactionPct}%",
                repeatCustomerRate = $"{repeatRate:0.0}%",
                chartSeries = chartSeries,
                chart7Days = chartSeries,
                goalBreakdown = goalBreakdown,
                goalDistribution = goalBreakdown,
                topSellers = topFoods,
                funnel = new
                {
                    pendingShipper = pendingShipper,
                    kitchenCooking = kitchenCooking,
                    delivering = delivering,
                    totalAllOrders = allOrders.Count,
                    onTimeSla = allOrders.Count > 0 ? $"{Math.Round((allOrders.Count(o => o.OrderStatus == "Completed") * 100.0) / Math.Max(1, allOrders.Count(o => o.OrderStatus != "Cancelled")), 1):0.0}%" : "100%"
                }
            });
        }
    }
}
