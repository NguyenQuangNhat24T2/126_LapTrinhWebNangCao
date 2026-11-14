using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace GrowViet.Models
{
    public class User
    {
        [Key]
        public int Id { get; set; }
        
        [Required]
        [MaxLength(100)]
        public string FullName { get; set; }
        
        [Required]
        [MaxLength(100)]
        public string Email { get; set; }
        
        [MaxLength(20)]
        public string Phone { get; set; } = "";
        
        [Required]
        public string PasswordHash { get; set; }
        
        public DateTime? DateOfBirth { get; set; }
        public string Gender { get; set; } = "Other";
        public double? Height { get; set; }
        public double? Weight { get; set; }
        public string ActivityLevel { get; set; } = "Sedentary";
        
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAt { get; set; } = DateTime.UtcNow;
        public bool IsActive { get; set; } = true;

        [NotMapped]
        public int? Age { get; set; }

        [NotMapped]
        public string? Goal { get; set; }

        [NotMapped]
        public double? TargetCalories { get; set; }

        [NotMapped]
        public double? TargetProtein { get; set; }

        [NotMapped]
        public double? TargetCarbs { get; set; }

        [NotMapped]
        public double? TargetFat { get; set; }

        public ICollection<UserRole> UserRoles { get; set; }
        public ICollection<Order> Orders { get; set; }
    }
}
