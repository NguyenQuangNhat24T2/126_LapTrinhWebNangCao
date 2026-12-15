using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc.ModelBinding.Validation;

namespace GrowViet.Models
{
    public class Food
    {
        [Key]
        public int Id { get; set; }
        
        public int CategoryId { get; set; }
        [JsonIgnore]
        [ValidateNever]
        public FoodCategory? Category { get; set; }
        
        [Required]
        [MaxLength(200)]
        public string Name { get; set; } = string.Empty;
        
        public string? Description { get; set; } = string.Empty;
        public string? ImageUrl { get; set; } = string.Empty;
        
        [Column(TypeName = "decimal(18,2)")]
        public decimal Price { get; set; }
        
        public double Calories { get; set; }
        public double Protein { get; set; }
        public double Carbs { get; set; }
        public double Fat { get; set; }
        
        public string? Ingredients { get; set; } = string.Empty;
        public string? Allergens { get; set; } = string.Empty;
        
        public bool IsAvailable { get; set; } = true;
        
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAt { get; set; }

        [JsonIgnore]
        [ValidateNever]
        public ICollection<OrderDetail>? OrderDetails { get; set; }
        [JsonIgnore]
        [ValidateNever]
        public ICollection<MealPlanFood>? MealPlanFoods { get; set; }
        [JsonIgnore]
        [ValidateNever]
        public ICollection<Review>? Reviews { get; set; }
    }
}
