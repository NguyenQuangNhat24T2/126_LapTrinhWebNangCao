using System.ComponentModel.DataAnnotations;

namespace GrowViet.Models
{
    public class Review
    {
        [Key]
        public int Id { get; set; }
        
        public int UserId { get; set; }
        public User User { get; set; }
        
        public int? FoodId { get; set; }
        public Food Food { get; set; }
        
        public int? OrderId { get; set; }
        public Order Order { get; set; }
        
        [Range(1, 5)]
        public int Rating { get; set; }
        
        public string Comment { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
