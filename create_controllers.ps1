$controllers = @{
    "AuthController.cs" = @"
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
            if (await _context.Users.AnyAsync(u => u.Email == dto.Email))
                return BadRequest("Email already exists.");

            var user = new User
            {
                FullName = dto.FullName,
                Email = dto.Email,
                Phone = dto.Phone,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password)
            };

            _context.Users.Add(user);
            await _context.SaveChangesAsync();

            // Default role is Customer
            var role = await _context.Roles.FirstOrDefaultAsync(r => r.Name == "Customer");
            if (role != null)
            {
                _context.UserRoles.Add(new UserRole { UserId = user.Id, RoleId = role.Id });
                await _context.SaveChangesAsync();
            }

            return Ok(new { message = "Registration successful" });
        }

        [HttpPost("login")]
        public async Task<IActionResult> Login(LoginDto dto)
        {
            var user = await _context.Users.Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
                                           .FirstOrDefaultAsync(u => u.Email == dto.Email);
            if (user == null || !BCrypt.Net.BCrypt.Verify(dto.Password, user.PasswordHash))
                return Unauthorized("Invalid credentials.");

            var claims = new List<Claim>
            {
                new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
                new Claim(ClaimTypes.Email, user.Email)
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
                Role = roles.FirstOrDefault() ?? "Customer"
            });
        }
    }
}
"@;
    "CategoriesController.cs" = @"
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using GrowViet.Data;
using GrowViet.Models;
using GrowViet.DTOs;

namespace GrowViet.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class CategoriesController : ControllerBase
    {
        private readonly GrowVietDbContext _context;

        public CategoriesController(GrowVietDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<IActionResult> GetCategories()
        {
            var cats = await _context.FoodCategories.ToListAsync();
            return Ok(cats);
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> GetCategory(int id)
        {
            var cat = await _context.FoodCategories.FindAsync(id);
            if (cat == null) return NotFound();
            return Ok(cat);
        }

        [HttpPost]
        public async Task<IActionResult> CreateCategory(CreateFoodCategoryDto dto)
        {
            var cat = new FoodCategory { Name = dto.Name, Description = dto.Description };
            _context.FoodCategories.Add(cat);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetCategory), new { id = cat.Id }, cat);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateCategory(int id, CreateFoodCategoryDto dto)
        {
            var cat = await _context.FoodCategories.FindAsync(id);
            if (cat == null) return NotFound();
            cat.Name = dto.Name;
            cat.Description = dto.Description;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteCategory(int id)
        {
            var cat = await _context.FoodCategories.FindAsync(id);
            if (cat == null) return NotFound();
            _context.FoodCategories.Remove(cat);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}
"@;
    "FoodsController.cs" = @"
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using GrowViet.Data;
using GrowViet.Models;
using GrowViet.DTOs;

namespace GrowViet.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class FoodsController : ControllerBase
    {
        private readonly GrowVietDbContext _context;

        public FoodsController(GrowVietDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<IActionResult> GetFoods()
        {
            var foods = await _context.Foods.Select(f => new FoodDto
            {
                Id = f.Id, CategoryId = f.CategoryId, Name = f.Name, Price = f.Price,
                Calories = f.Calories, IsAvailable = f.IsAvailable, ImageUrl = f.ImageUrl
            }).ToListAsync();
            return Ok(foods);
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> GetFood(int id)
        {
            var f = await _context.Foods.FindAsync(id);
            if (f == null) return NotFound();
            return Ok(new FoodDto {
                Id = f.Id, CategoryId = f.CategoryId, Name = f.Name, Price = f.Price,
                Calories = f.Calories, IsAvailable = f.IsAvailable, ImageUrl = f.ImageUrl,
                Description = f.Description, Protein = f.Protein, Carbs = f.Carbs,
                Fat = f.Fat, Ingredients = f.Ingredients, Allergens = f.Allergens
            });
        }

        [HttpPost]
        public async Task<IActionResult> CreateFood(CreateFoodDto dto)
        {
            var f = new Food {
                CategoryId = dto.CategoryId, Name = dto.Name, Price = dto.Price,
                Calories = dto.Calories, IsAvailable = dto.IsAvailable, ImageUrl = dto.ImageUrl,
                Description = dto.Description, Protein = dto.Protein, Carbs = dto.Carbs,
                Fat = dto.Fat, Ingredients = dto.Ingredients, Allergens = dto.Allergens
            };
            _context.Foods.Add(f);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetFood), new { id = f.Id }, f);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateFood(int id, CreateFoodDto dto)
        {
            var f = await _context.Foods.FindAsync(id);
            if (f == null) return NotFound();
            f.CategoryId = dto.CategoryId; f.Name = dto.Name; f.Price = dto.Price;
            f.Calories = dto.Calories; f.IsAvailable = dto.IsAvailable; f.ImageUrl = dto.ImageUrl;
            f.Description = dto.Description; f.Protein = dto.Protein; f.Carbs = dto.Carbs;
            f.Fat = dto.Fat; f.Ingredients = dto.Ingredients; f.Allergens = dto.Allergens;
            f.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteFood(int id)
        {
            var f = await _context.Foods.FindAsync(id);
            if (f == null) return NotFound();
            _context.Foods.Remove(f);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}
"@;
    "MealPlansController.cs" = @"
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using GrowViet.Data;
using GrowViet.Models;
using GrowViet.DTOs;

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

        [HttpPost]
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
    }
}
"@;
    "OrdersController.cs" = @"
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using GrowViet.Data;
using GrowViet.Models;
using GrowViet.DTOs;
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
            if (userIdStr == null) return Unauthorized();
            int userId = int.Parse(userIdStr);

            decimal totalAmount = 0;
            var order = new Order {
                UserId = userId, OrderType = dto.OrderType, Note = dto.Note
            };
            _context.Orders.Add(order);
            await _context.SaveChangesAsync();

            foreach(var item in dto.Details)
            {
                var food = await _context.Foods.FindAsync(item.FoodId);
                if (food != null) {
                    var od = new OrderDetail {
                        OrderId = order.Id, FoodId = food.Id, Quantity = item.Quantity,
                        UnitPrice = food.Price, SubTotal = item.Quantity * food.Price
                    };
                    totalAmount += od.SubTotal;
                    _context.OrderDetails.Add(od);
                }
            }
            
            order.TotalAmount = totalAmount;
            await _context.SaveChangesAsync();

            return Ok(new { orderId = order.Id, totalAmount = order.TotalAmount });
        }
        
        [HttpGet]
        public async Task<IActionResult> GetOrders()
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userIdStr == null) return Unauthorized();
            int userId = int.Parse(userIdStr);
            
            var orders = await _context.Orders.Where(o => o.UserId == userId).ToListAsync();
            return Ok(orders);
        }
    }
}
"@
}

foreach ($key in $controllers.Keys) {
    $path = "Controllers\$key"
    Set-Content -Path $path -Value $controllers[$key]
}
