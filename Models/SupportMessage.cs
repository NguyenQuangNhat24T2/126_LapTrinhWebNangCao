using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace GrowViet.Models
{
    public class SupportMessage
    {
        [Key]
        public int Id { get; set; }

        public int UserId { get; set; }
        public User? User { get; set; }

        [MaxLength(150)]
        public string UserName { get; set; } = "";

        [MaxLength(150)]
        public string UserEmail { get; set; } = "";

        // "Customer" hoặc "Admin"
        [MaxLength(50)]
        public string SenderRole { get; set; } = "Customer";

        public int? AdminId { get; set; }

        [Required]
        public string Content { get; set; } = "";

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public bool IsRead { get; set; } = false;
    }
}

