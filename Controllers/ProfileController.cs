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
    public class ProfileController : ControllerBase
    {
        private readonly GrowVietDbContext _context;
        public ProfileController(GrowVietDbContext context) { _context = context; }

        private int? GetCurrentUserId()
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (int.TryParse(userIdStr, out int id))
            {
                return id;
            }
            return null;
        }

        [HttpGet("me")]
        public async Task<IActionResult> GetProfile()
        {
            var userId = GetCurrentUserId();
            if (!userId.HasValue) return Unauthorized(new { message = "Vui lòng đăng nhập lại." });

            var user = await _context.Users.FindAsync(userId.Value);
            if (user == null) return NotFound(new { message = "Không tìm thấy người dùng." });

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
                user.DateOfBirth,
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
                user.CreatedAt,
                user.UpdatedAt
            });
        }

        [HttpGet("nutrition")]
        public async Task<IActionResult> GetNutritionProfile()
        {
            var userId = GetCurrentUserId();
            if (!userId.HasValue) return Unauthorized(new { message = "Vui lòng đăng nhập lại." });

            var user = await _context.Users.FindAsync(userId.Value);
            if (user == null) return NotFound(new { message = "Không tìm thấy người dùng." });

            var profile = await _context.NutritionProfiles.FirstOrDefaultAsync(p => p.UserId == user.Id);
            var goal = await _context.NutritionGoals.FirstOrDefaultAsync(g => g.UserId == user.Id);

            return Ok(new
            {
                userId = user.Id,
                fullName = user.FullName,
                height = user.Height ?? profile?.Height,
                weight = user.Weight ?? profile?.Weight,
                gender = user.Gender ?? profile?.Gender,
                activityLevel = user.ActivityLevel ?? profile?.ActivityLevel,
                age = profile?.Age,
                bmi = profile?.BMI,
                bmr = profile?.BMR,
                tdee = profile?.TDEE,
                goal = goal?.GoalType
            });
        }

        [HttpPut("me")]
        public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileDto dto)
        {
            var userId = GetCurrentUserId();
            if (!userId.HasValue) return Unauthorized(new { message = "Vui lòng đăng nhập lại." });

            var user = await _context.Users.FindAsync(userId.Value);
            if (user == null) return NotFound(new { message = "Không tìm thấy người dùng." });

            if (!string.IsNullOrWhiteSpace(dto.FullName)) user.FullName = dto.FullName.Trim();
            if (!string.IsNullOrWhiteSpace(dto.Phone)) user.Phone = dto.Phone.Trim();
            if (dto.Height.HasValue && dto.Height.Value > 0) user.Height = dto.Height.Value;
            if (dto.Weight.HasValue && dto.Weight.Value > 0) user.Weight = dto.Weight.Value;
            if (!string.IsNullOrWhiteSpace(dto.Gender)) user.Gender = dto.Gender.Trim();
            if (!string.IsNullOrWhiteSpace(dto.ActivityLevel)) user.ActivityLevel = dto.ActivityLevel.Trim();

            if (!string.IsNullOrWhiteSpace(dto.Street) || !string.IsNullOrWhiteSpace(dto.District) || 
                !string.IsNullOrWhiteSpace(dto.ShippingAddress) || !string.IsNullOrWhiteSpace(dto.Address))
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
                    AddressHelper.ParseAddress(dto.ShippingAddress ?? dto.Address, out streetToSave, out wardToSave, out districtToSave, out cityToSave);
                }

                var existingAddr = await _context.Addresses
                    .Where(a => a.UserId == user.Id)
                    .OrderByDescending(a => a.IsDefault)
                    .FirstOrDefaultAsync();

                if (existingAddr != null)
                {
                    existingAddr.Street = streetToSave;
                    existingAddr.Ward = wardToSave;
                    existingAddr.District = districtToSave;
                    existingAddr.City = cityToSave;
                    existingAddr.IsDefault = true;
                }
                else
                {
                    _context.Addresses.Add(new Address
                    {
                        UserId = user.Id,
                        Street = streetToSave,
                        Ward = wardToSave,
                        District = districtToSave,
                        City = cityToSave,
                        IsDefault = true
                    });
                }
            }

            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            return Ok(new { success = true, message = "Cập nhật hồ sơ thành công" });
        }

        [HttpPut("nutrition")]
        [HttpPost("nutrition")]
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

            // 1. Cập nhật các trường thể trạng vào bảng Users trong SQL Server
            if (model.Height.HasValue && model.Height.Value > 0)
                user.Height = model.Height.Value;

            if (model.Weight.HasValue && model.Weight.Value > 0)
                user.Weight = model.Weight.Value;

            if (!string.IsNullOrWhiteSpace(model.Gender))
                user.Gender = model.Gender.Trim();

            if (!string.IsNullOrWhiteSpace(model.ActivityLevel))
                user.ActivityLevel = model.ActivityLevel.Trim();

            if (model.Age.HasValue && model.Age.Value > 0 && user.DateOfBirth == null)
                user.DateOfBirth = DateTime.UtcNow.AddYears(-model.Age.Value);

            user.UpdatedAt = DateTime.UtcNow;

            // 2. Cập nhật hoặc lưu vào bảng NutritionProfiles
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

            // 3. Cập nhật mục tiêu vào bảng NutritionGoals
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

        [HttpPut("password")]
        public async Task<IActionResult> ChangePassword([FromBody] string newPassword)
        {
            var userId = GetCurrentUserId();
            if (!userId.HasValue) return Unauthorized();

            var user = await _context.Users.FindAsync(userId.Value);
            if (user == null) return NotFound();

            user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(newPassword);
            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            return Ok(new { success = true, message = "Đổi mật khẩu thành công" });
        }
    }
}
