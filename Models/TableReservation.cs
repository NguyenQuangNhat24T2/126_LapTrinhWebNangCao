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
        public string CustomerName { get; set; } = string.Empty;
        public string CustomerPhone { get; set; } = string.Empty;
        public string Note { get; set; } = string.Empty;
    }
}
