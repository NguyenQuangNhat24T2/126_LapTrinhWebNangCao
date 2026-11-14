using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace GrowViet.Models
{
    public class MealPlan
    {
        [Key]
        public int Id { get; set; }
        
        [Required]
        [MaxLength(200)]
        public string Name { get; set; }
        
        public string Description { get; set; }
        public string Goal { get; set; }
        public int DurationDays { get; set; }
        public int MealsPerDay { get; set; }
        public double CaloriesPerDay { get; set; }
        
        [Column(TypeName = "decimal(18,2)")]
        public decimal Price { get; set; }
        
        public string ImageUrl { get; set; }
        public bool IsActive { get; set; } = true;

        public ICollection<MealPlanFood> MealPlanFoods { get; set; }
    }
}
