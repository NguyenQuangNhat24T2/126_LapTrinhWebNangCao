using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using GrowViet.Data;
using GrowViet.Models;
using GrowViet.DTOs;
using System.Security.Claims;

namespace GrowViet.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class ChatController : ControllerBase
    {
        private readonly GrowVietDbContext _context;
        public ChatController(GrowVietDbContext context)
        {
            _context = context;
        }

        // ====================================================================
        // KHÁCH HÀNG: LẤY LỊCH SỬ TIN NHẮN
        // ====================================================================
        [HttpGet("my-messages")]
        public async Task<IActionResult> GetMyMessages()
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userIdStr == null) return Unauthorized(new { message = "Vui lòng đăng nhập lại." });
            int userId = int.Parse(userIdStr);

            var messages = await _context.SupportMessages
                .Where(m => m.UserId == userId)
                .OrderBy(m => m.CreatedAt)
                .Select(m => new {
                    m.Id,
                    m.UserId,
                    m.UserName,
                    m.UserEmail,
                    m.SenderRole,
                    m.Content,
                    m.CreatedAt,
                    m.IsRead
                })
                .ToListAsync();

            // Đánh dấu đã đọc các tin nhắn từ Admin gửi cho khách
            var unreadAdminMsgs = await _context.SupportMessages
                .Where(m => m.UserId == userId && m.SenderRole == "Admin" && !m.IsRead)
                .ToListAsync();

            if (unreadAdminMsgs.Any())
            {
                foreach (var msg in unreadAdminMsgs)
                {
                    msg.IsRead = true;
                }
                await _context.SaveChangesAsync();
            }

            return Ok(messages);
        }

        // ====================================================================
        // KHÁCH HÀNG: GỬI TIN NHẮN MỚI CHO ADMIN / CHUYÊN GIA
        // ====================================================================
        [HttpPost("send")]
        public async Task<IActionResult> SendMessage([FromBody] SendMessageDto dto)
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userIdStr == null) return Unauthorized(new { message = "Vui lòng đăng nhập lại." });
            int userId = int.Parse(userIdStr);

            if (string.IsNullOrWhiteSpace(dto?.Content))
            {
                return BadRequest(new { message = "Nội dung tin nhắn không được để trống." });
            }

            var user = await _context.Users.FindAsync(userId);
            if (user == null) return Unauthorized(new { message = "Tài khoản không tồn tại." });

            var msg = new SupportMessage
            {
                UserId = userId,
                UserName = !string.IsNullOrWhiteSpace(user.FullName) ? user.FullName : "Khách hàng",
                UserEmail = user.Email ?? "",
                SenderRole = "Customer",
                Content = dto.Content.Trim(),
                CreatedAt = DateTime.UtcNow,
                IsRead = false // Chưa đọc đối với Admin
            };

            _context.SupportMessages.Add(msg);
            await _context.SaveChangesAsync();

            return Ok(new {
                success = true,
                message = new {
                    msg.Id,
                    msg.UserId,
                    msg.UserName,
                    msg.UserEmail,
                    msg.SenderRole,
                    msg.Content,
                    msg.CreatedAt,
                    msg.IsRead
                }
            });
        }

        // ====================================================================
        // ADMIN: LẤY DANH SÁCH CÁC CUỘC HỘI THOẠI KHÁCH HÀNG
        // ====================================================================
        [HttpGet("admin/conversations")]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> GetAdminConversations()
        {
            var allMessages = await _context.SupportMessages
                .OrderByDescending(m => m.CreatedAt)
                .ToListAsync();

            var conversations = allMessages
                .GroupBy(m => m.UserId)
                .Select(g => {
                    var lastMsg = g.First(); // do đã OrderByDescending
                    var user = _context.Users.FirstOrDefault(u => u.Id == g.Key);
                    return new {
                        UserId = g.Key,
                        UserName = user?.FullName ?? lastMsg.UserName,
                        UserEmail = user?.Email ?? lastMsg.UserEmail,
                        UserPhone = user?.Phone ?? "",
                        LastMessage = lastMsg.Content,
                        LastMessageTime = lastMsg.CreatedAt,
                        LastSenderRole = lastMsg.SenderRole,
                        UnreadCount = g.Count(m => m.SenderRole == "Customer" && !m.IsRead)
                    };
                })
                .OrderByDescending(c => c.UnreadCount > 0 ? 1 : 0)
                .ThenByDescending(c => c.LastMessageTime)
                .ToList();

            return Ok(conversations);
        }

        // ====================================================================
        // ADMIN: LẤY CHI TIẾT TIN NHẮN VỚI 1 KHÁCH HÀNG & ĐÁNH DẤU ĐÃ ĐỌC
        // ====================================================================
        [HttpGet("admin/conversation/{userId}")]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> GetConversationWithUser(int userId)
        {
            var messages = await _context.SupportMessages
                .Where(m => m.UserId == userId)
                .OrderBy(m => m.CreatedAt)
                .Select(m => new {
                    m.Id,
                    m.UserId,
                    m.UserName,
                    m.UserEmail,
                    m.SenderRole,
                    m.Content,
                    m.CreatedAt,
                    m.IsRead
                })
                .ToListAsync();

            // Đánh dấu đã đọc các tin nhắn của khách
            var unreadCustomerMsgs = await _context.SupportMessages
                .Where(m => m.UserId == userId && m.SenderRole == "Customer" && !m.IsRead)
                .ToListAsync();

            if (unreadCustomerMsgs.Any())
            {
                foreach (var msg in unreadCustomerMsgs)
                {
                    msg.IsRead = true;
                }
                await _context.SaveChangesAsync();
            }

            return Ok(messages);
        }

        // ====================================================================
        // ADMIN: GỬI TIN NHẮN PHẢN HỒI CHO KHÁCH HÀNG
        // ====================================================================
        [HttpPost("admin/reply")]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> AdminReply([FromBody] AdminReplyDto dto)
        {
            if (dto == null || string.IsNullOrWhiteSpace(dto.Content))
            {
                return BadRequest(new { message = "Nội dung phản hồi không được để trống." });
            }

            var adminIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            int? adminId = adminIdStr != null ? int.Parse(adminIdStr) : null;

            var targetUser = await _context.Users.FindAsync(dto.UserId);
            if (targetUser == null)
            {
                return NotFound(new { message = "Không tìm thấy khách hàng mục tiêu." });
            }

            var msg = new SupportMessage
            {
                UserId = dto.UserId,
                UserName = targetUser.FullName ?? "Khách hàng",
                UserEmail = targetUser.Email ?? "",
                SenderRole = "Admin",
                AdminId = adminId,
                Content = dto.Content.Trim(),
                CreatedAt = DateTime.UtcNow,
                IsRead = false // Chưa đọc đối với Khách
            };

            _context.SupportMessages.Add(msg);
            await _context.SaveChangesAsync();

            return Ok(new {
                success = true,
                message = new {
                    msg.Id,
                    msg.UserId,
                    msg.UserName,
                    msg.SenderRole,
                    msg.Content,
                    msg.CreatedAt,
                    msg.IsRead
                }
            });
        }

        // ====================================================================
        // ADMIN: ĐẾM TỔNG SỐ TIN NHẮN CHƯA ĐỌC (CHO BADGE HEADER)
        // ====================================================================
        [HttpGet("admin/unread-count")]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> GetAdminTotalUnreadCount()
        {
            var count = await _context.SupportMessages
                .CountAsync(m => m.SenderRole == "Customer" && !m.IsRead);
            return Ok(new { unreadCount = count });
        }
    }
}

