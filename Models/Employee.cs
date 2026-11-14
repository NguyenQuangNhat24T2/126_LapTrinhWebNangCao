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
