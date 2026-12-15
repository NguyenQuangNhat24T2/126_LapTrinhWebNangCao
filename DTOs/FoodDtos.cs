namespace GrowViet.DTOs
{
    public class FoodDto
    {
        public int Id { get; set; }
        public int CategoryId { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? Description { get; set; }
        public string? ImageUrl { get; set; }
        public decimal Price { get; set; }
        public double Calories { get; set; }
        public double Protein { get; set; }
        public double Carbs { get; set; }
        public double Fat { get; set; }
        public string? Ingredients { get; set; }
        public string? Allergens { get; set; }
        public bool IsAvailable { get; set; }
        public string? CategoryName { get; set; }
    }
    public class CreateFoodDto
    {
        public int CategoryId { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? Description { get; set; }
        public string? ImageUrl { get; set; }
        public decimal Price { get; set; }
        public double Calories { get; set; }
        public double Protein { get; set; }
        public double Carbs { get; set; }
        public double Fat { get; set; }
        public string? Ingredients { get; set; }
        public string? Allergens { get; set; }
        public bool IsAvailable { get; set; } = true;
    }
    public class UpdateFoodDto : CreateFoodDto { }
}
