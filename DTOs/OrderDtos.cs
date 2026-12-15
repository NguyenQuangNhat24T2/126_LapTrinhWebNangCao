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
        public string OrderType { get; set; } = "Delivery";
        public string? Note { get; set; }
        public string? ReceiverName { get; set; }
        public string? ReceiverPhone { get; set; }
        public string? ShippingAddress { get; set; }
        public string? Street { get; set; }
        public string? Ward { get; set; }
        public string? District { get; set; }
        public string? City { get; set; }
        public bool? SaveAsDefault { get; set; } = true;
        public string? PaymentMethod { get; set; }
        public int? TableReservationId { get; set; }
        public int? DeliveryAddressId { get; set; }
        public string? VoucherCode { get; set; }
        public decimal DiscountAmount { get; set; } = 0;
        public decimal? TotalAmount { get; set; }
        public List<CreateOrderDetailDto>? Details { get; set; }
        public List<CreateOrderDetailDto>? Items { get; set; }
    }
    public class CreateOrderDetailDto
    {
        public int FoodId { get; set; }
        public int Quantity { get; set; }
    }
    public class AssignShipperDto
    {
        public int ShipperId { get; set; }
        public string ShipperName { get; set; } = "";
    }
}
