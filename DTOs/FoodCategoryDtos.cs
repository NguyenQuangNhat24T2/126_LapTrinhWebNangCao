namespace GrowViet.DTOs
{
    public class FoodCategoryDto
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public string Description { get; set; }
    }
    public class CreateFoodCategoryDto
    {
        public string Name { get; set; }
        public string Description { get; set; }
    }
}
