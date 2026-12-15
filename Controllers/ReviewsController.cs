using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using GrowViet.Data;
using GrowViet.Helpers;
using GrowViet.Models;
using System.Security.Claims;

namespace GrowViet.Controllers
{
    public class CreateReviewDto
    {
        public int OrderId { get; set; }
        public int Rating { get; set; }
        public List<string>? Tags { get; set; }
        public string? Comment { get; set; }
    }

    [Route("api/[controller]")]
    [ApiController]
    public class ReviewsController : ControllerBase
    {
        private readonly GrowVietDbContext _context;

        public ReviewsController(GrowVietDbContext context)
        {
            _context = context;
        }

        [HttpPost]
        [Authorize]
        public async Task<IActionResult> CreateReview([FromBody] CreateReviewDto dto)
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userIdStr == null) return Unauthorized(new { message = "Vui lòng đăng nhập lại." });
            int userId = int.Parse(userIdStr);

            if (dto == null || dto.OrderId <= 0)
            {
                return BadRequest(new { message = "Thông tin đơn hàng không hợp lệ." });
            }

            if (dto.Rating < 1 || dto.Rating > 5)
            {
                return BadRequest(new { message = "Số sao đánh giá phải từ 1 đến 5." });
            }

            var order = await _context.Orders
                .Include(o => o.OrderDetails)
                .FirstOrDefaultAsync(o => o.Id == dto.OrderId && o.UserId == userId);

            if (order == null)
            {
                return NotFound(new { message = "Không tìm thấy đơn hàng của bạn." });
            }

            if (!string.Equals(order.OrderStatus, "Completed", StringComparison.OrdinalIgnoreCase))
            {
                return BadRequest(new { message = "Chỉ có thể đánh giá đơn hàng đã hoàn tất." });
            }

            bool alreadyReviewed = await _context.Reviews
                .AnyAsync(r => r.OrderId == dto.OrderId && r.UserId == userId);

            if (alreadyReviewed)
            {
                return BadRequest(new { message = "Bạn đã đánh giá đơn hàng này rồi." });
            }

            var cleanTags = (dto.Tags ?? new List<string>())
                .Where(t => !string.IsNullOrWhiteSpace(t))
                .Select(t => t.Trim())
                .Distinct()
                .ToList();

            var cleanComment = (dto.Comment ?? "").Trim();
            if (cleanComment.Length > 500)
            {
                cleanComment = cleanComment.Substring(0, 500);
            }

            string finalComment;
            if (cleanTags.Any() && !string.IsNullOrEmpty(cleanComment))
            {
                finalComment = $"[TAGS: {string.Join(" | ", cleanTags)}] {cleanComment}";
            }
            else if (cleanTags.Any())
            {
                finalComment = $"[TAGS: {string.Join(" | ", cleanTags)}]";
            }
            else
            {
                finalComment = string.IsNullOrEmpty(cleanComment) ? "Khách hàng hài lòng với đơn hàng." : cleanComment;
            }

            int? firstFoodId = order.OrderDetails.FirstOrDefault()?.FoodId;
            var vnNow = TimeHelper.GetVietnamNow();

            var review = new Review
            {
                UserId = userId,
                OrderId = order.Id,
                FoodId = firstFoodId,
                Rating = dto.Rating,
                Comment = finalComment,
                CreatedAt = vnNow
            };

            _context.Reviews.Add(review);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                success = true,
                message = "🎉 Cảm ơn bạn đã gửi đánh giá cho NutriBite!",
                review = new
                {
                    review.Id,
                    review.OrderId,
                    review.FoodId,
                    review.Rating,
                    review.Comment,
                    review.CreatedAt
                }
            });
        }

        [HttpGet("my-reviews")]
        [Authorize]
        public async Task<IActionResult> GetMyReviews()
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userIdStr == null) return Unauthorized(new { message = "Vui lòng đăng nhập lại." });
            int userId = int.Parse(userIdStr);

            var reviews = await _context.Reviews
                .AsNoTracking()
                .Where(r => r.UserId == userId)
                .OrderByDescending(r => r.CreatedAt)
                .Select(r => new
                {
                    r.Id,
                    r.OrderId,
                    r.FoodId,
                    r.Rating,
                    r.Comment,
                    r.CreatedAt
                })
                .ToListAsync();

            return Ok(reviews);
        }

        [HttpGet("highlights")]
        [AllowAnonymous]
        public async Task<IActionResult> GetHighlights()
        {
            var highlights = await _context.Reviews
                .AsNoTracking()
                .Include(r => r.User)
                .Include(r => r.Food)
                .Where(r => r.Rating >= 4)
                .OrderByDescending(r => r.CreatedAt)
                .Take(6)
                .Select(r => new
                {
                    r.Id,
                    CustomerName = r.User != null ? r.User.FullName : "Khách hàng NutriBite",
                    FoodName = r.Food != null ? r.Food.Name : "Thực đơn Dinh dưỡng NutriBite",
                    r.Rating,
                    r.Comment,
                    r.CreatedAt
                })
                .ToListAsync();

            return Ok(highlights);
        }
    }
}
