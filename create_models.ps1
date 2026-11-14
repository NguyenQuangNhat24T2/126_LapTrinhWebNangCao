$models = @{
    "NutritionProfile.cs" = @"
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
"@;
    "NutritionGoal.cs" = @"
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
"@;
    "Address.cs" = @"
using System.ComponentModel.DataAnnotations;

namespace GrowViet.Models
{
    public class Address
    {
        [Key]
        public int Id { get; set; }
        public int UserId { get; set; }
        public User User { get; set; }
        public string Street { get; set; }
        public string City { get; set; }
        public string District { get; set; }
        public string Ward { get; set; }
        public bool IsDefault { get; set; }
    }
}
"@;
    "DeliverySchedule.cs" = @"
using System;
using System.ComponentModel.DataAnnotations;

namespace GrowViet.Models
{
    public class DeliverySchedule
    {
        [Key]
        public int Id { get; set; }
        public int OrderId { get; set; }
        public Order Order { get; set; }
        public DateTime DeliveryDate { get; set; }
        public TimeSpan DeliveryTime { get; set; }
        public string Status { get; set; }
        public int? DeliveryStaffId { get; set; }
        public string Note { get; set; }
    }
}
"@;
    "Payment.cs" = @"
using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace GrowViet.Models
{
    public class Payment
    {
        [Key]
        public int Id { get; set; }
        public int OrderId { get; set; }
        public Order Order { get; set; }
        [Column(TypeName = "decimal(18,2)")]
        public decimal Amount { get; set; }
        public string PaymentMethod { get; set; }
        public string Status { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
"@;
    "Restaurant.cs" = @"
using System.ComponentModel.DataAnnotations;

namespace GrowViet.Models
{
    public class Restaurant
    {
        [Key]
        public int Id { get; set; }
        public string Name { get; set; }
        public string Address { get; set; }
        public string Phone { get; set; }
    }
}
"@;
    "Table.cs" = @"
using System.ComponentModel.DataAnnotations;

namespace GrowViet.Models
{
    public class Table
    {
        [Key]
        public int Id { get; set; }
        public int RestaurantId { get; set; }
        public Restaurant Restaurant { get; set; }
        public string TableNumber { get; set; }
        public int Capacity { get; set; }
        public string Status { get; set; }
    }
}
"@;
    "TableReservation.cs" = @"
using System;
using System.ComponentModel.DataAnnotations;

namespace GrowViet.Models
{
    public class TableReservation
    {
        [Key]
        public int Id { get; set; }
        public int UserId { get; set; }
        public User User { get; set; }
        public int TableId { get; set; }
        public Table Table { get; set; }
        public DateTime ReservationDate { get; set; }
        public TimeSpan ReservationTime { get; set; }
        public int NumberOfPeople { get; set; }
        public string Status { get; set; }
    }
}
"@;
    "Promotion.cs" = @"
using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace GrowViet.Models
{
    public class Promotion
    {
        [Key]
        public int Id { get; set; }
        public string Code { get; set; }
        public string Description { get; set; }
        [Column(TypeName = "decimal(18,2)")]
        public decimal DiscountPercent { get; set; }
        public DateTime StartDate { get; set; }
        public DateTime EndDate { get; set; }
        public bool IsActive { get; set; }
    }
}
"@;
    "Notification.cs" = @"
using System;
using System.ComponentModel.DataAnnotations;

namespace GrowViet.Models
{
    public class Notification
    {
        [Key]
        public int Id { get; set; }
        public int UserId { get; set; }
        public User User { get; set; }
        public string Title { get; set; }
        public string Message { get; set; }
        public bool IsRead { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
"@;
    "Employee.cs" = @"
using System.ComponentModel.DataAnnotations;

namespace GrowViet.Models
{
    public class Employee
    {
        [Key]
        public int Id { get; set; }
        public int UserId { get; set; }
        public User User { get; set; }
        public int RestaurantId { get; set; }
        public Restaurant Restaurant { get; set; }
        public string Position { get; set; } // KitchenStaff, DeliveryStaff, Manager
    }
}
"@
}

foreach ($key in $models.Keys) {
    $path = "Models\$key"
    Set-Content -Path $path -Value $models[$key]
}
