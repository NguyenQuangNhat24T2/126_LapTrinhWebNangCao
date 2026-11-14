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
    public class UsersController : ControllerBase
    {
        private readonly GrowVietDbContext _context;

        public UsersController(GrowVietDbContext context)
        {
            _context = context;
        }

        private int? GetCurrentUserId()
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (int.TryParse(userIdStr, out int id))
            {
                return id;
            }
            return null;
        }

        [HttpGet]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> GetUsers()
        {
            var users = await _context.Users.Include(u => u.UserRoles).ThenInclude(ur => ur.Role).ToListAsync();
            return Ok(users.Select(u => new
            {
                u.Id,
                u.FullName,
                u.Email,
                u.Phone,
                u.Height,
                u.Weight,
                u.Gender,
                u.ActivityLevel,
                u.IsActive,
                u.CreatedAt,
                Role = u.UserRoles.FirstOrDefault()?.Role.Name ?? "Customer"
            }));
        }

        [HttpPut("{id}/status")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> UpdateStatus(int id, [FromBody] bool isActive)
        {
            var user = await _context.Users.FindAsync(id);
            if (user == null) return NotFound();

            user.IsActive = isActive;
            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
            
            return Ok(new { message = "Cập nhật trạng thái thành công" });
        }

        [HttpPut("update-profile")]
        [HttpPost("update-profile")]
        public async Task<IActionResult> UpdateNutritionProfile([FromBody] UpdateProfileDto model)
        {
            var userId = GetCurrentUserId();
            if (!userId.HasValue) 
                return Unauthorized(new { success = false, message = "Vui lòng đăng nhập lại." });

            var user = await _context.Users.FindAsync(userId.Value);
            if (user == null) 
                return NotFound(new { success = false, message = "Không tìm thấy người dùng." });

            // Cập nhật các trường thể trạng và mục tiêu dinh dưỡng trên đối tượng User
            if (!string.IsNullOrWhiteSpace(model.Gender))
                user.Gender = model.Gender.Trim();
            if (model.Age.HasValue)
                user.Age = model.Age.Value;
            if (model.Height.HasValue && model.Height.Value > 0)
                user.Height = model.Height.Value;
            if (model.Weight.HasValue && model.Weight.Value > 0)
                user.Weight = model.Weight.Value;
            if (!string.IsNullOrWhiteSpace(model.ActivityLevel))
                user.ActivityLevel = model.ActivityLevel.Trim();
            if (!string.IsNullOrWhiteSpace(model.Goal))
                user.Goal = model.Goal.Trim();
            if (model.TargetCalories.HasValue)
                user.TargetCalories = model.TargetCalories.Value;
            if (model.TargetProtein.HasValue)
                user.TargetProtein = model.TargetProtein.Value;
            if (model.TargetCarbs.HasValue)
                user.TargetCarbs = model.TargetCarbs.Value;
            if (model.TargetFat.HasValue)
                user.TargetFat = model.TargetFat.Value;

            if (model.Age.HasValue && model.Age.Value > 0 && user.DateOfBirth == null)
                user.DateOfBirth = DateTime.UtcNow.AddYears(-model.Age.Value);

            user.UpdatedAt = DateTime.UtcNow;

            // Đồng bộ NutritionProfile
            var profile = await _context.NutritionProfiles.FirstOrDefaultAsync(p => p.UserId == user.Id);
            if (profile == null)
            {
                profile = new NutritionProfile
                {
                    UserId = user.Id,
                    Height = user.Height ?? (model.Height ?? 170),
                    Weight = user.Weight ?? (model.Weight ?? 65),
                    Age = model.Age ?? 25,
                    Gender = user.Gender ?? "Other",
                    ActivityLevel = user.ActivityLevel ?? "Sedentary",
                    BMI = model.BMI ?? (user.Height.HasValue && user.Height.Value > 0 && user.Weight.HasValue 
                        ? Math.Round(user.Weight.Value / Math.Pow(user.Height.Value / 100, 2), 1) : 22),
                    BMR = model.BMR ?? 1600,
                    TDEE = model.TDEE ?? (model.TargetCalories ?? 2000),
                    CreatedAt = DateTime.UtcNow
                };
                _context.NutritionProfiles.Add(profile);
            }
            else
            {
                if (model.Height.HasValue && model.Height.Value > 0) profile.Height = model.Height.Value;
                if (model.Weight.HasValue && model.Weight.Value > 0) profile.Weight = model.Weight.Value;
                if (model.Age.HasValue && model.Age.Value > 0) profile.Age = model.Age.Value;
                if (!string.IsNullOrWhiteSpace(model.Gender)) profile.Gender = model.Gender.Trim();
                if (!string.IsNullOrWhiteSpace(model.ActivityLevel)) profile.ActivityLevel = model.ActivityLevel.Trim();
                if (model.BMI.HasValue && model.BMI.Value > 0) profile.BMI = model.BMI.Value;
                if (model.BMR.HasValue && model.BMR.Value > 0) profile.BMR = model.BMR.Value;
                if (model.TDEE.HasValue && model.TDEE.Value > 0) profile.TDEE = model.TDEE.Value;
            }

            var goalType = model.Goal ?? model.GoalType;
            if (!string.IsNullOrWhiteSpace(goalType))
            {
                var goal = await _context.NutritionGoals.FirstOrDefaultAsync(g => g.UserId == user.Id);
                if (goal == null)
                {
                    goal = new NutritionGoal
                    {
                        UserId = user.Id,
                        GoalType = goalType,
                        TargetWeight = user.Weight ?? 65,
                        DurationWeeks = 8
                    };
                    _context.NutritionGoals.Add(goal);
                }
                else
                {
                    goal.GoalType = goalType;
                }
            }

            await _context.SaveChangesAsync();

            return Ok(new
            {
                success = true,
                message = "Cập nhật hồ sơ dinh dưỡng thành công!",
                data = new
                {
                    user.Id,
                    user.FullName,
                    user.Height,
                    user.Weight,
                    user.Gender,
                    user.ActivityLevel,
                    Age = profile.Age,
                    BMI = profile.BMI,
                    BMR = profile.BMR,
                    TDEE = profile.TDEE,
                    Goal = goalType,
                    user.UpdatedAt
                }
            });
        }

        [HttpGet("profile")]
        public async Task<IActionResult> GetUserProfile()
        {
            var userId = GetCurrentUserId();
            if (!userId.HasValue) 
                return Unauthorized(new { success = false, message = "Vui lòng đăng nhập lại." });

            var user = await _context.Users.FindAsync(userId.Value);
            if (user == null) 
                return NotFound(new { success = false, message = "Không tìm thấy người dùng." });

            var defaultAddress = await _context.Addresses
                .Where(a => a.UserId == user.Id)
                .OrderByDescending(a => a.IsDefault)
                .FirstOrDefaultAsync();

            string fullAddress = AddressHelper.FormatCleanAddress(defaultAddress);

            return Ok(new
            {
                user.Id,
                user.FullName,
                user.Email,
                user.Phone,
                user.Gender,
                user.Height,
                user.Weight,
                user.ActivityLevel,
                Address = fullAddress,
                ShippingAddress = fullAddress,
                DefaultAddress = defaultAddress != null ? new
                {
                    defaultAddress.Id,
                    Street = AddressHelper.SanitizeStreet(defaultAddress.Street),
                    Ward = AddressHelper.CleanPart(defaultAddress.Ward),
                    District = AddressHelper.CleanPart(defaultAddress.District),
                    City = string.IsNullOrWhiteSpace(defaultAddress.City) ? "Đà Nẵng" : AddressHelper.CleanPart(defaultAddress.City),
                    defaultAddress.IsDefault,
                    FormattedAddress = fullAddress
                } : null,
                user.UpdatedAt
            });
        }
    }
}
