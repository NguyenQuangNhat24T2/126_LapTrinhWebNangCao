using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using GrowViet.Data;

namespace GrowViet.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class PromotionsController : ControllerBase
    {
        private readonly GrowVietDbContext _context;

        public PromotionsController(GrowVietDbContext context)
        {
            _context = context;
        }

        [HttpGet("validate")]
        [AllowAnonymous]
        public async Task<IActionResult> Validate([FromQuery] string? code)
        {
            var normalizedCode = code?.Trim().ToUpperInvariant();
            if (string.IsNullOrEmpty(normalizedCode))
            {
                return BadRequest(new { message = "Vui lòng nhập mã giảm giá." });
            }

            var promo = await _context.Promotions
                .AsNoTracking()
                .FirstOrDefaultAsync(p => p.Code.ToUpper() == normalizedCode);

            if (promo == null)
            {
                return NotFound(new { message = "Mã giảm giá không tồn tại." });
            }

            if (!promo.IsActive)
            {
                return BadRequest(new { message = "Mã giảm giá hiện đang tạm ngưng." });
            }

            var now = DateTime.UtcNow;
            if (now < promo.StartDate || now > promo.EndDate)
            {
                return BadRequest(new { message = "Mã giảm giá đã hết hạn sử dụng." });
            }

            return Ok(new
            {
                code = promo.Code,
                description = promo.Description,
                discountPercent = promo.DiscountPercent
            });
        }

        [HttpGet("active")]
        [AllowAnonymous]
        public async Task<IActionResult> GetActivePromotions()
        {
            var now = DateTime.UtcNow;
            var promotions = await _context.Promotions
                .AsNoTracking()
                .Where(p => p.IsActive && p.StartDate <= now && p.EndDate >= now)
                .OrderByDescending(p => p.DiscountPercent)
                .Select(p => new
                {
                    id = p.Id,
                    code = p.Code,
                    description = p.Description,
                    discountPercent = p.DiscountPercent,
                    startDate = p.StartDate,
                    endDate = p.EndDate
                })
                .ToListAsync();

            return Ok(promotions);
        }
    }
}
