using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using GrowViet.Data;
using GrowViet.Models;
using System.Security.Claims;

namespace GrowViet.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class DineInController : ControllerBase
    {
        private readonly GrowVietDbContext _context;
        public DineInController(GrowVietDbContext context) { _context = context; }

        // --- TABLES ---

        [HttpGet("tables")]
        public async Task<IActionResult> GetTables()
        {
            var tables = await _context.Tables.OrderBy(t => t.TableNumber).ToListAsync();
            return Ok(tables);
        }

        [HttpPost("tables")]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> AddTable([FromBody] Table dto)
        {
            var rest = await _context.Restaurants.FirstOrDefaultAsync();
            if (rest == null) return BadRequest("Chưa có nhà hàng");
            dto.RestaurantId = rest.Id;
            dto.Status = "Available";
            _context.Tables.Add(dto);
            await _context.SaveChangesAsync();
            return Ok(new { message = "Thêm bàn thành công" });
        }

        [HttpPut("tables/{id}/status")]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> UpdateTableStatus(int id, [FromBody] string status)
        {
            var table = await _context.Tables.FindAsync(id);
            if (table == null) return NotFound();
            table.Status = status;
            await _context.SaveChangesAsync();
            return Ok(new { message = "Cập nhật thành công" });
        }

        [HttpPut("tables/{id}")]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> EditTable(int id, [FromBody] Table dto)
        {
            var table = await _context.Tables.FindAsync(id);
            if (table == null) return NotFound();
            table.TableNumber = dto.TableNumber;
            table.Capacity = dto.Capacity;
            await _context.SaveChangesAsync();
            return Ok(new { message = "Sửa bàn thành công" });
        }

        // --- RESERVATIONS ---

        [HttpGet("reservations")]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> GetAllReservations()
        {
            var res = await _context.TableReservations
                .Include(r => r.User).Include(r => r.Table)
                .OrderByDescending(r => r.ReservationDate).ThenByDescending(r => r.ReservationTime)
                .Select(r => new {
                    r.Id,
                    CustomerName = r.User.FullName,
                    TableName = r.Table.TableNumber,
                    Date = r.ReservationDate.ToString("yyyy-MM-dd"),
                    Time = r.ReservationTime.ToString(@"hh\:mm"),
                    r.NumberOfPeople,
                    r.Status
                }).ToListAsync();
            return Ok(res);
        }

        [HttpGet("reservations/me")]
        [Authorize]
        public async Task<IActionResult> GetMyReservations()
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userIdStr == null) return Unauthorized();
            int userId = int.Parse(userIdStr);

            var res = await _context.TableReservations
                .Include(r => r.Table)
                .Where(r => r.UserId == userId)
                .OrderByDescending(r => r.ReservationDate).ThenByDescending(r => r.ReservationTime)
                .Select(r => new {
                    r.Id,
                    TableName = r.Table.TableNumber,
                    Date = r.ReservationDate.ToString("yyyy-MM-dd"),
                    Time = r.ReservationTime.ToString(@"hh\:mm"),
                    r.NumberOfPeople,
                    r.Status
                }).ToListAsync();
            return Ok(res);
        }

        public class CreateReservationDto {
            public int TableId { get; set; }
            public DateTime Date { get; set; }
            public TimeSpan Time { get; set; }
            public int NumberOfPeople { get; set; }
        }

        [HttpPost("reservations")]
        [Authorize]
        public async Task<IActionResult> CreateReservation([FromBody] CreateReservationDto dto)
        {
            var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userIdStr == null) return Unauthorized();
            int userId = int.Parse(userIdStr);

            // Check overlap
            var overlaps = await _context.TableReservations
                .Where(r => r.TableId == dto.TableId 
                        && r.ReservationDate.Date == dto.Date.Date 
                        && r.Status != "Cancelled")
                .ToListAsync();

            bool hasOverlap = overlaps.Any(r => Math.Abs((r.ReservationTime - dto.Time).TotalHours) < 2);
            if (hasOverlap) return BadRequest("Bàn này đã được đặt trong khoảng thời gian đó. Vui lòng chọn giờ khác.");

            var res = new TableReservation {
                UserId = userId,
                TableId = dto.TableId,
                ReservationDate = dto.Date,
                ReservationTime = dto.Time,
                NumberOfPeople = dto.NumberOfPeople,
                Status = "Pending"
            };
            _context.TableReservations.Add(res);
            await _context.SaveChangesAsync();
            return Ok(new { message = "Đặt bàn thành công", reservationId = res.Id });
        }

        [HttpPut("reservations/{id}/status")]
        [Authorize(Roles = "Admin,Manager")]
        public async Task<IActionResult> UpdateReservationStatus(int id, [FromBody] string status)
        {
            var res = await _context.TableReservations.FindAsync(id);
            if (res == null) return NotFound();
            res.Status = status;
            
            if (status == "Confirmed" || status == "Occupied") {
                var table = await _context.Tables.FindAsync(res.TableId);
                if(table != null) table.Status = status == "Occupied" ? "Occupied" : "Reserved";
            }
            if (status == "Completed" || status == "Cancelled") {
                var table = await _context.Tables.FindAsync(res.TableId);
                if(table != null) table.Status = "Available";
            }

            await _context.SaveChangesAsync();
            return Ok(new { message = "Cập nhật thành công" });
        }
    }
}
