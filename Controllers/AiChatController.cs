using GrowViet.DTOs;
using GrowViet.Services;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace GrowViet.Controllers
{
    [Route("api/ai-chat")]
    [ApiController]
    public class AiChatController : ControllerBase
    {
        private readonly NutriBotAiService _aiService;

        public AiChatController(NutriBotAiService aiService)
        {
            _aiService = aiService;
        }

        /// <summary>
        /// Kiểm tra trạng thái cấu hình Gemini AI (không lộ API Key).
        /// </summary>
        [HttpGet("status")]
        public IActionResult GetStatus()
        {
            return Ok(_aiService.GetStatus());
        }

        /// <summary>
        /// Hỏi đáp cùng Trợ lý AI NutriBot (hỗ trợ cả khách vãng lai và khách đã đăng nhập).
        /// </summary>
        [HttpPost("ask")]
        public async Task<IActionResult> Ask([FromBody] AiChatRequestDto dto)
        {
            if (dto == null || string.IsNullOrWhiteSpace(dto.Message))
                return BadRequest(new { message = "Vui lòng nhập nội dung câu hỏi." });

            string trimmed = dto.Message.Trim();
            if (trimmed.Length > 1000)
                return BadRequest(new { message = "Câu hỏi tối đa 1000 ký tự." });

            dto.Message = trimmed;

            int? userId = null;
            if (User?.Identity?.IsAuthenticated == true)
            {
                var idStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
                if (int.TryParse(idStr, out int parsed))
                    userId = parsed;
            }

            var response = await _aiService.AskAsync(dto, userId);
            return Ok(response);
        }
    }
}
