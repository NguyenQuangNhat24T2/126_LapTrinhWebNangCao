using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace GrowViet.Models
{
    public class Food
    {
        [Key]
        public int Id { get; set; }
        
        public int CategoryId { get; set; }
        public FoodCategory Category { get; set; }
        
        [Required]
        [MaxLength(200)]
        public string Name { get; set; }
        
        public string Description { get; set; }
        public string ImageUrl { get; set; }
        
        [Column(TypeName = "decimal(18,2)")]
        public decimal Price { get; set; }
        
        public double Calories { get; set; }
        public double Protein { get; set; }
        public double Carbs { get; set; }
        public double Fat { get; set; }
        
        public string Ingredients { get; set; }
        public string Allergens { get; set; }
        
        public bool IsAvailable { get; set; } = true;
        
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAt { get; set; }

        public ICollection<OrderDetail> OrderDetails { get; set; }
        public ICollection<MealPlanFood> MealPlanFoods { get; set; }
        public ICollection<Review> Reviews { get; set; }
    }
}
