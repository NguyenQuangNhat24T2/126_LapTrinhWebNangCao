using System.ComponentModel.DataAnnotations;

namespace GrowViet.Models
{
    public class FoodCategory
    {
        [Key]
        public int Id { get; set; }
        
        [Required]
        [MaxLength(100)]
        public string Name { get; set; }
        
        public string Description { get; set; }

        public ICollection<Food> Foods { get; set; }
    }
}
