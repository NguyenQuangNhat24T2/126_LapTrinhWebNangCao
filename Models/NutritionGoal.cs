using System.ComponentModel.DataAnnotations;

namespace GrowViet.Models
{
    public class NutritionGoal
    {
        [Key]
        public int Id { get; set; }
        public int UserId { get; set; }
        public User User { get; set; }
        public string GoalType { get; set; } // GainWeight, LoseWeight, etc.
        public double TargetWeight { get; set; }
        public int DurationWeeks { get; set; }
    }
}
