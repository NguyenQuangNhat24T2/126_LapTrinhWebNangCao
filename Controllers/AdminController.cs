using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using GrowViet.Data;
using GrowViet.Helpers;

namespace GrowViet.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = "Admin,Manager")]
    public class AdminController : ControllerBase
    {
        private readonly GrowVietDbContext _context;

        public AdminController(GrowVietDbContext context)
        {
            _context = context;
        }

        [HttpGet("staff-overview")]
        public async Task<IActionResult> GetStaffOverview()
        {
            var today = TimeHelper.GetVietnamNow().Date;

            var shipperUsers = await _context.Users
                .AsNoTracking()
                .Where(u => u.UserRoles.Any(ur => ur.Role.Name == "DeliveryStaff"))
                .OrderBy(u => u.Id)
                .Select(u => new { u.Id, u.FullName, u.Email, u.Phone, u.IsActive })
                .ToListAsync();

            var activeSchedules = await _context.DeliverySchedules
                .AsNoTracking()
                .Include(ds => ds.Order)
                .Where(ds => ds.DeliveryStaffId.HasValue && ds.Order.OrderStatus != "Cancelled")
                .ToListAsync();

            var shippers = shipperUsers.Select((u, idx) =>
            {
                var mySchedules = activeSchedules.Where(s => s.DeliveryStaffId == u.Id).ToList();
                decimal codInHand = mySchedules
                    .Where(s => string.Equals(s.Order.OrderStatus, "Delivering", StringComparison.OrdinalIgnoreCase) &&
                                !string.Equals(s.Order.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase))
                    .Sum(s => s.Order.TotalAmount);
                int deliveringCount = mySchedules.Count(s => string.Equals(s.Order.OrderStatus, "Delivering", StringComparison.OrdinalIgnoreCase));
                int completedCount = mySchedules.Count(s => string.Equals(s.Order.OrderStatus, "Completed", StringComparison.OrdinalIgnoreCase));

                string plate = u.Id == 4 ? "43-C1 882.19"
                    : (u.Email == "shipper2@nutribite.vn" ? "43-D1 567.89"
                    : (u.Email == "shipper3@nutribite.vn" ? "43-K2 312.45" : $"43-NB {u.Id:D3}"));

                string roleLabel = idx == 0 ? "Shipper trưởng" : "Đối tác Giao hàng";

                return new
                {
                    u.Id,
                    Name = u.FullName,
                    u.Email,
                    u.Phone,
                    Plate = plate,
                    RoleLabel = roleLabel,
                    CodInHand = codInHand,
                    DeliveringCount = deliveringCount,
                    CompletedCount = completedCount,
                    IsOnline = u.IsActive
                };
            }).ToList();

            var kitchenUsers = await _context.Users
                .AsNoTracking()
                .Where(u => u.UserRoles.Any(ur => ur.Role.Name == "KitchenStaff"))
                .OrderBy(u => u.Id)
                .Select(u => new { u.Id, u.FullName, u.Email, u.Phone, u.IsActive })
                .ToListAsync();

            var kitchen = kitchenUsers.Select((u, idx) =>
            {
                bool isHead = idx == 0 || u.Id == 3;
                string displayName = isHead && !u.FullName.StartsWith("Chef", StringComparison.OrdinalIgnoreCase)
                    ? $"Chef {u.FullName}"
                    : u.FullName;

                string position = isHead ? "Bếp trưởng điều hành KDS"
                    : (u.Email == "bep2@nutribite.vn" ? "Phụ bếp chế biến"
                    : (u.Email == "bep3@nutribite.vn" ? "Đóng gói & Dán tem Macro" : "Nhân sự Bếp"));

                return new
                {
                    u.Id,
                    Name = displayName,
                    RawName = u.FullName,
                    u.Email,
                    u.Phone,
                    Position = position,
                    IsHeadChef = isHead,
                    IsActive = u.IsActive
                };
            }).ToList();

            var todayOrders = await _context.Orders
                .AsNoTracking()
                .Where(o => o.OrderDate >= today || o.CreatedAt >= today)
                .ToListAsync();

            int cookingCount = todayOrders.Count(o =>
                o.OrderStatus == "Preparing" ||
                o.OrderStatus == "Confirmed" ||
                o.OrderStatus == "Cooking");

            int doneCount = todayOrders.Count(o =>
                o.OrderStatus == "Completed" ||
                o.OrderStatus == "Delivering" ||
                o.OrderStatus == "Ready");

            return Ok(new
            {
                shippers,
                kitchen,
                kitchenStats = new
                {
                    cookingCount,
                    doneCount
                }
            });
        }
    }
}
