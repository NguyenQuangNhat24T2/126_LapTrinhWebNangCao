using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using GrowViet.Data;
using GrowViet.Models;
using GrowViet.DTOs;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.IdentityModel.Tokens;
using System.Text;

namespace GrowViet.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class AuthController : ControllerBase
    {
        private readonly GrowVietDbContext _context;
        private readonly IConfiguration _config;

        public AuthController(GrowVietDbContext context, IConfiguration config)
        {
            _context = context;
            _config = config;
        }

        [HttpPost("register")]
        public async Task<IActionResult> Register(RegisterDto dto)
        {
            if (dto == null || string.IsNullOrWhiteSpace(dto.Email))
                return BadRequest(new { success = false, message = "Vui lòng cung cấp địa chỉ Email hợp lệ." });

            var cleanEmail = dto.Email.Trim().ToLowerInvariant();

            if (await _context.Users.AnyAsync(u => u.Email.ToLower() == cleanEmail))
                return BadRequest(new { success = false, message = "Email already exists. Địa chỉ email này đã được sử dụng." });

            if (string.IsNullOrWhiteSpace(dto.Password))
                return BadRequest(new { success = false, message = "Vui lòng nhập mật khẩu hợp lệ." });

            var fullName = string.IsNullOrWhiteSpace(dto.FullName) 
                ? (cleanEmail.Split('@')[0] ?? "Thành viên NutriBite") 
                : dto.FullName.Trim();

            var phone = string.IsNullOrWhiteSpace(dto.Phone) ? "" : dto.Phone.Trim();

            var user = new User
            {
                FullName = fullName,
                Email = cleanEmail,
                Phone = phone,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password),
                Gender = "Other",
                ActivityLevel = "Sedentary",
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow,
                IsActive = true
            };

            try
            {
                _context.Users.Add(user);
                await _context.SaveChangesAsync();

                // Gán quyền mặc định Customer
                var customerRole = await _context.Roles.FirstOrDefaultAsync(r => r.Name == "Customer");
                if (customerRole == null)
                {
                    customerRole = new Role { Name = "Customer" };
                    _context.Roles.Add(customerRole);
                    await _context.SaveChangesAsync();
                }

                _context.UserRoles.Add(new UserRole { UserId = user.Id, RoleId = customerRole.Id });
                await _context.SaveChangesAsync();

                return Ok(new { success = true, message = "Đăng ký tài khoản thành công!" });
            }
            catch (DbUpdateException ex)
            {
                Console.WriteLine($"[Register DbUpdateException] Error inserting user: {ex.InnerException?.Message ?? ex.Message}");
                return BadRequest(new { success = false, message = "Đăng ký thất bại. Vui lòng kiểm tra lại thông tin hoặc thử lại sau." });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[Register Exception] Unexpected error: {ex.Message}");
                return BadRequest(new { success = false, message = "Đăng ký thất bại do lỗi hệ thống. Vui lòng thử lại sau." });
            }
        }

        [HttpPost("login")]
        public async Task<IActionResult> Login(LoginDto dto)
        {
            var identifier = dto.Email?.Trim();
            if (string.IsNullOrEmpty(identifier))
                return BadRequest("Vui lòng cung cấp Email hoặc Số điện thoại.");

            // Chuẩn hóa số điện thoại nếu người dùng nhập định dạng quốc tế hoặc nội địa
            string altPhone = null;
            if (identifier.StartsWith("+84") && identifier.Length > 3)
            {
                altPhone = "0" + identifier.Substring(3);
            }
            else if (identifier.StartsWith("0") && identifier.Length > 1)
            {
                altPhone = "+84" + identifier.Substring(1);
            }

            var user = await _context.Users.Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
                                           .FirstOrDefaultAsync(u => u.Email == identifier 
                                                                  || (u.Phone != null && (u.Phone == identifier || (altPhone != null && u.Phone == altPhone))));
            if (user == null || !BCrypt.Net.BCrypt.Verify(dto.Password, user.PasswordHash))
                return Unauthorized("Tài khoản hoặc mật khẩu không chính xác.");

            var claims = new List<Claim>
            {
                new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
                new Claim(ClaimTypes.Email, user.Email ?? identifier),
                new Claim(ClaimTypes.Name, user.FullName ?? user.Email ?? "Thành viên NutriBite")
            };

            var roles = user.UserRoles.Select(ur => ur.Role.Name).ToList();
            foreach(var role in roles)
            {
                claims.Add(new Claim(ClaimTypes.Role, role));
            }

            var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_config["Jwt:Key"]));
            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var token = new JwtSecurityToken(
                issuer: _config["Jwt:Issuer"],
                audience: _config["Jwt:Audience"],
                claims: claims,
                expires: DateTime.Now.AddDays(7),
                signingCredentials: creds
            );

            return Ok(new TokenDto
            {
                Token = new JwtSecurityTokenHandler().WriteToken(token),
                Role = roles.FirstOrDefault() ?? "Customer",
                FullName = user.FullName,
                Email = user.Email
            });
        }
    }
}
