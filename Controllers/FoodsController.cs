using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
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
                Calories = f.Calories, IsAvailable = f.IsAvailable, ImageUrl = f.ImageUrl,
                Protein = f.Protein, Carbs = f.Carbs, Fat = f.Fat, CategoryName = f.Category.Name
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

        private const string DefaultFoodImageUrl = "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=80";

        [HttpPost]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> CreateFood([FromBody] CreateFoodDto dto)
        {
            if (string.IsNullOrWhiteSpace(dto.Name))
                return BadRequest(new { message = "Tên món ăn không được để trống." });

            var f = new Food {
                CategoryId = dto.CategoryId > 0 ? dto.CategoryId : 3,
                Name = dto.Name.Trim(),
                Price = dto.Price,
                Calories = dto.Calories,
                IsAvailable = dto.IsAvailable,
                ImageUrl = string.IsNullOrWhiteSpace(dto.ImageUrl) ? DefaultFoodImageUrl : dto.ImageUrl.Trim(),
                Description = dto.Description?.Trim() ?? string.Empty,
                Protein = dto.Protein,
                Carbs = dto.Carbs,
                Fat = dto.Fat,
                Ingredients = dto.Ingredients?.Trim() ?? string.Empty,
                Allergens = dto.Allergens?.Trim() ?? string.Empty
            };
            _context.Foods.Add(f);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetFood), new { id = f.Id }, f);
        }

        [HttpPut("{id}")]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> UpdateFood(int id, [FromBody] CreateFoodDto dto)
        {
            var f = await _context.Foods.FindAsync(id);
            if (f == null) return NotFound(new { message = "Không tìm thấy món ăn." });
            if (string.IsNullOrWhiteSpace(dto.Name))
                return BadRequest(new { message = "Tên món ăn không được để trống." });

            f.CategoryId = dto.CategoryId > 0 ? dto.CategoryId : f.CategoryId;
            f.Name = dto.Name.Trim();
            f.Price = dto.Price;
            f.Calories = dto.Calories;
            f.IsAvailable = dto.IsAvailable;
            f.ImageUrl = string.IsNullOrWhiteSpace(dto.ImageUrl) ? DefaultFoodImageUrl : dto.ImageUrl.Trim();
            f.Description = dto.Description?.Trim() ?? string.Empty;
            f.Protein = dto.Protein;
            f.Carbs = dto.Carbs;
            f.Fat = dto.Fat;
            f.Ingredients = dto.Ingredients?.Trim() ?? f.Ingredients ?? string.Empty;
            f.Allergens = dto.Allergens?.Trim() ?? f.Allergens ?? string.Empty;
            f.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("{id}")]
        [Authorize(Roles = "Admin,Manager")]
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
