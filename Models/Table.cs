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
