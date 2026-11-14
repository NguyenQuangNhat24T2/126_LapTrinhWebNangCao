using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace GrowViet.Models
{
    public class Order
    {
        [Key]
        public int Id { get; set; }
        
        public int UserId { get; set; }
        public User User { get; set; }
        
        public string OrderType { get; set; }
        public DateTime OrderDate { get; set; } = DateTime.UtcNow;
        
        public int? DeliveryAddressId { get; set; }
        public int? TableReservationId { get; set; }
        
        public DateTime? ScheduledTime { get; set; }
        
        [Column(TypeName = "decimal(18,2)")]
        public decimal TotalAmount { get; set; }
        
        public string PaymentStatus { get; set; } = "Pending";
        public string OrderStatus { get; set; } = "Pending";
        
        public string Note { get; set; }
        
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAt { get; set; }

        public ICollection<OrderDetail> OrderDetails { get; set; }
    }
}
