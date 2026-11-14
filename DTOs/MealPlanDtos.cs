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

    public class SubscribeMealPlanDto
    {
        public int PlanId { get; set; }
        public string? PlanName { get; set; }
        public int DurationDays { get; set; } = 7;
        public double KcalPerDay { get; set; }
        public DateTime StartDate { get; set; }
        public DateTime EndDate { get; set; }
        public string? BreakfastTime { get; set; }
        public string? LunchTime { get; set; }
        public string? DinnerTime { get; set; }
        public string? ReceiverName { get; set; }
        public string? ReceiverPhone { get; set; }
        public string? DeliveryAddress { get; set; }
        public string? Note { get; set; }
        public string? PaymentMethod { get; set; }
        public decimal TotalPrice { get; set; }
    }
}
