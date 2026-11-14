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
