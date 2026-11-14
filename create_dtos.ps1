$dtos = @{
    "AuthDtos.cs" = @"
using System.ComponentModel.DataAnnotations;

namespace GrowViet.DTOs
{
    public class RegisterDto
    {
        [Required]
        public string FullName { get; set; }
        [Required, EmailAddress]
        public string Email { get; set; }
        [Required]
        public string Password { get; set; }
        public string Phone { get; set; }
    }

    public class LoginDto
    {
        [Required, EmailAddress]
        public string Email { get; set; }
        [Required]
        public string Password { get; set; }
    }
    
    public class TokenDto
    {
        public string Token { get; set; }
        public string Role { get; set; }
    }
}
"@;
    "UserDto.cs" = @"
namespace GrowViet.DTOs
{
    public class UserDto
    {
        public int Id { get; set; }
        public string FullName { get; set; }
        public string Email { get; set; }
        public string Phone { get; set; }
    }
}
"@;
    "FoodCategoryDtos.cs" = @"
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
"@;
    "FoodDtos.cs" = @"
namespace GrowViet.DTOs
{
    public class FoodDto
    {
        public int Id { get; set; }
        public int CategoryId { get; set; }
        public string Name { get; set; }
        public string Description { get; set; }
        public string ImageUrl { get; set; }
        public decimal Price { get; set; }
        public double Calories { get; set; }
        public double Protein { get; set; }
        public double Carbs { get; set; }
        public double Fat { get; set; }
        public string Ingredients { get; set; }
        public string Allergens { get; set; }
        public bool IsAvailable { get; set; }
    }
    public class CreateFoodDto
    {
        public int CategoryId { get; set; }
        public string Name { get; set; }
        public string Description { get; set; }
        public string ImageUrl { get; set; }
        public decimal Price { get; set; }
        public double Calories { get; set; }
        public double Protein { get; set; }
        public double Carbs { get; set; }
        public double Fat { get; set; }
        public string Ingredients { get; set; }
        public string Allergens { get; set; }
        public bool IsAvailable { get; set; }
    }
}
"@;
    "MealPlanDtos.cs" = @"
using System.Collections.Generic;
namespace GrowViet.DTOs
{
    public class MealPlanDto
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public string Description { get; set; }
        public string Goal { get; set; }
        public int DurationDays { get; set; }
        public int MealsPerDay { get; set; }
        public double CaloriesPerDay { get; set; }
        public decimal Price { get; set; }
        public string ImageUrl { get; set; }
        public bool IsActive { get; set; }
    }
    public class CreateMealPlanDto
    {
        public string Name { get; set; }
        public string Description { get; set; }
        public string Goal { get; set; }
        public int DurationDays { get; set; }
        public int MealsPerDay { get; set; }
        public double CaloriesPerDay { get; set; }
        public decimal Price { get; set; }
        public string ImageUrl { get; set; }
        public List<int> FoodIds { get; set; }
    }
}
"@;
    "OrderDtos.cs" = @"
using System.Collections.Generic;
namespace GrowViet.DTOs
{
    public class OrderDto
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public string OrderType { get; set; }
        public decimal TotalAmount { get; set; }
        public string PaymentStatus { get; set; }
        public string OrderStatus { get; set; }
    }
    public class CreateOrderDto
    {
        public string OrderType { get; set; }
        public string Note { get; set; }
        public List<CreateOrderDetailDto> Details { get; set; }
    }
    public class CreateOrderDetailDto
    {
        public int FoodId { get; set; }
        public int Quantity { get; set; }
    }
}
"@
}

foreach ($key in $dtos.Keys) {
    $path = "DTOs\$key"
    Set-Content -Path $path -Value $dtos[$key]
}
