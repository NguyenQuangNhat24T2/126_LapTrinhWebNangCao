using System;
using System.ComponentModel.DataAnnotations;

namespace GrowViet.Models
{
    public class NutritionProfile
    {
        [Key]
        public int Id { get; set; }
        public int UserId { get; set; }
        public User User { get; set; }
        public double Height { get; set; }
        public double Weight { get; set; }
        public int Age { get; set; }
        public string Gender { get; set; }
        public string ActivityLevel { get; set; }
        public double BMI { get; set; }
        public double BMR { get; set; }
        public double TDEE { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
