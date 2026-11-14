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

        [HttpPost]
        [Authorize(Roles = "Admin,Manager")]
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
        [Authorize(Roles = "Admin,Manager")]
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
