using GrowViet.Data;
using GrowViet.Helpers;
using GrowViet.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace GrowViet.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = "Admin,Manager")]
    public class TablesController : ControllerBase
    {
        private readonly GrowVietDbContext _context;

        public TablesController(GrowVietDbContext context)
        {
            _context = context;
        }

        public class ReserveTableRequest
        {
            public int TableId { get; set; }
            public string CustomerName { get; set; } = string.Empty;
            public string CustomerPhone { get; set; } = string.Empty;
            public int GuestCount { get; set; } = 2;
            public string ReservationTime { get; set; } = string.Empty;
            public string? Note { get; set; }
        }

        public class MergeTablesRequest
        {
            public int MainTableId { get; set; }
            public List<int> SubTableIds { get; set; } = new();
        }

        public class TransferTableRequest
        {
            public int FromTableId { get; set; }
            public int ToTableId { get; set; }
        }

        // GET /api/Tables
        [HttpGet]
        public async Task<IActionResult> GetTables([FromQuery] int? restaurantId = null)
        {
            var targetRestaurantId = restaurantId ?? 1;
            var tables = await _context.Tables
                .Where(t => t.RestaurantId == targetRestaurantId)
                .OrderBy(t => t.Id)
                .ToListAsync();

            var tableIds = tables.Select(t => t.Id).ToList();
            var today = TimeHelper.GetVietnamNow().Date;

            var reservations = await _context.TableReservations
                .Include(r => r.User)
                .Where(r => tableIds.Contains(r.TableId)
                    && r.ReservationDate.Date >= today.AddDays(-1)
                    && (r.Status == "Pending" || r.Status == "Confirmed" || r.Status == "Reserved" || r.Status == "CheckedIn"))
                .OrderByDescending(r => r.Id)
                .ToListAsync();

            var openDineInOrders = await _context.Orders
                .Include(o => o.OrderDetails)
                    .ThenInclude(od => od.Food)
                .Where(o => o.OrderType == "DineIn"
                    && o.OrderStatus != "Completed"
                    && o.OrderStatus != "Cancelled")
                .OrderByDescending(o => o.CreatedAt)
                .ToListAsync();

            var tableLookup = tables.ToDictionary(t => t.Id, t => t);

            var result = tables.Select(t =>
            {
                var subTables = tables
                    .Where(sub => sub.MergedWithTableId == t.Id)
                    .Select(sub => new
                    {
                        sub.Id,
                        sub.TableNumber,
                        sub.Capacity,
                        sub.Area
                    })
                    .ToList();

                var mergedMainName = t.MergedWithTableId.HasValue && tableLookup.TryGetValue(t.MergedWithTableId.Value, out var mainT)
                    ? mainT.TableNumber
                    : null;

                var effectiveCapacity = t.Capacity + subTables.Sum(s => s.Capacity);

                var upcomingRes = reservations
                    .FirstOrDefault(r => r.TableId == t.Id && (r.Status == "Pending" || r.Status == "Confirmed" || r.Status == "Reserved"));

                var checkedInResIds = reservations
                    .Where(r => r.TableId == t.Id && r.Status == "CheckedIn")
                    .Select(r => r.Id)
                    .ToHashSet();

                var activeOrder = openDineInOrders.FirstOrDefault(o =>
                    (o.TableReservationId.HasValue && checkedInResIds.Contains(o.TableReservationId.Value))
                    || (!string.IsNullOrEmpty(o.Note) && (
                        o.Note.Contains($"[{t.TableNumber}]", StringComparison.OrdinalIgnoreCase)
                        || o.Note.Contains($"[BÀN {t.TableNumber}]", StringComparison.OrdinalIgnoreCase)
                        || o.Note.Contains($"Bàn: {t.TableNumber}", StringComparison.OrdinalIgnoreCase)
                        || o.Note.Contains($"TableId:{t.Id}]", StringComparison.OrdinalIgnoreCase)
                    )));

                return new
                {
                    t.Id,
                    t.RestaurantId,
                    t.TableNumber,
                    t.Capacity,
                    effectiveCapacity,
                    t.Status,
                    t.Area,
                    t.MergedWithTableId,
                    mergedWithTableNumber = mergedMainName,
                    mergedSubTables = subTables,
                    upcomingReservation = upcomingRes == null ? null : new
                    {
                        upcomingRes.Id,
                        customerName = !string.IsNullOrWhiteSpace(upcomingRes.CustomerName) ? upcomingRes.CustomerName : (upcomingRes.User?.FullName ?? "Khách đặt bàn"),
                        customerPhone = !string.IsNullOrWhiteSpace(upcomingRes.CustomerPhone) ? upcomingRes.CustomerPhone : (upcomingRes.User?.Phone ?? ""),
                        guestCount = upcomingRes.NumberOfPeople,
                        reservationDate = upcomingRes.ReservationDate,
                        reservationTime = upcomingRes.ReservationTime.ToString(@"hh\:mm"),
                        upcomingRes.Note,
                        upcomingRes.Status
                    },
                    activeOrder = activeOrder == null ? null : new
                    {
                        activeOrder.Id,
                        orderCode = $"#DH{activeOrder.Id:D5}",
                        activeOrder.TotalAmount,
                        activeOrder.OrderStatus,
                        activeOrder.PaymentStatus,
                        activeOrder.CreatedAt,
                        activeOrder.Note,
                        itemCount = activeOrder.OrderDetails?.Sum(d => d.Quantity) ?? 0,
                        items = activeOrder.OrderDetails?.Select(d => new
                        {
                            d.FoodId,
                            foodName = d.Food?.Name ?? "Món ăn",
                            d.Quantity,
                            d.UnitPrice,
                            subTotal = d.Quantity * d.UnitPrice,
                            calories = d.Food?.Calories ?? 0,
                            protein = d.Food?.Protein ?? 0,
                            carbs = d.Food?.Carbs ?? 0,
                            fat = d.Food?.Fat ?? 0
                        }).ToList()
                    }
                };
            });

            return Ok(result);
        }

        // POST /api/Tables/reserve
        [HttpPost("reserve")]
        public async Task<IActionResult> ReserveTable([FromBody] ReserveTableRequest req)
        {
            var table = await _context.Tables.FindAsync(req.TableId);
            if (table == null)
                return NotFound(new { message = "Không tìm thấy bàn." });

            if (table.Status == "Occupied")
                return BadRequest(new { message = $"{table.TableNumber} đang phục vụ khách, không thể đặt trước." });

            if (table.MergedWithTableId.HasValue)
                return BadRequest(new { message = $"{table.TableNumber} đang được ghép với bàn khác." });

            var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            int userId = int.TryParse(userIdClaim, out var parsedId) ? parsedId : 0;
            if (userId == 0 || !await _context.Users.AnyAsync(u => u.Id == userId))
            {
                userId = await _context.Users.Select(u => u.Id).FirstOrDefaultAsync();
            }

            var vnNow = TimeHelper.GetVietnamNow();
            DateTime resDate = vnNow.Date;
            TimeSpan resTime = vnNow.TimeOfDay;

            if (!string.IsNullOrWhiteSpace(req.ReservationTime))
            {
                if (TimeSpan.TryParse(req.ReservationTime.Trim(), out var ts))
                {
                    resTime = ts;
                }
                else if (DateTime.TryParse(req.ReservationTime.Trim(), out var dt))
                {
                    resDate = dt.Date;
                    resTime = dt.TimeOfDay;
                }
            }

            var reservation = new TableReservation
            {
                UserId = userId,
                TableId = table.Id,
                ReservationDate = resDate,
                ReservationTime = resTime,
                NumberOfPeople = req.GuestCount > 0 ? req.GuestCount : table.Capacity,
                Status = "Confirmed",
                CustomerName = req.CustomerName?.Trim() ?? "Khách đặt bàn",
                CustomerPhone = req.CustomerPhone?.Trim() ?? "",
                Note = req.Note?.Trim() ?? ""
            };

            _context.TableReservations.Add(reservation);
            table.Status = "Reserved";
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = $"Đã đặt trước {table.TableNumber} cho {reservation.CustomerName}.",
                reservationId = reservation.Id,
                tableId = table.Id,
                status = table.Status
            });
        }

        // POST /api/Tables/checkin/{tableId}
        [HttpPost("checkin/{tableId}")]
        public async Task<IActionResult> CheckInTable(int tableId)
        {
            var table = await _context.Tables.FindAsync(tableId);
            if (table == null)
                return NotFound(new { message = "Không tìm thấy bàn." });

            var activeReservations = await _context.TableReservations
                .Where(r => r.TableId == tableId && (r.Status == "Pending" || r.Status == "Confirmed" || r.Status == "Reserved"))
                .ToListAsync();

            foreach (var res in activeReservations)
            {
                res.Status = "CheckedIn";
            }

            table.Status = "Occupied";

            var mergedSubTables = await _context.Tables
                .Where(t => t.MergedWithTableId == tableId)
                .ToListAsync();
            foreach (var sub in mergedSubTables)
            {
                sub.Status = "Occupied";
            }

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = $"Đã nhận bàn {table.TableNumber} thành công.",
                tableId = table.Id,
                status = table.Status
            });
        }

        // POST /api/Tables/merge
        [HttpPost("merge")]
        public async Task<IActionResult> MergeTables([FromBody] MergeTablesRequest req)
        {
            if (req.SubTableIds == null || req.SubTableIds.Count == 0)
                return BadRequest(new { message = "Vui lòng chọn ít nhất 1 bàn phụ để ghép." });

            var mainTable = await _context.Tables.FindAsync(req.MainTableId);
            if (mainTable == null)
                return NotFound(new { message = "Không tìm thấy bàn chính." });

            if (mainTable.MergedWithTableId.HasValue)
                return BadRequest(new { message = $"{mainTable.TableNumber} đang là bàn phụ của bàn khác." });

            var subIds = req.SubTableIds.Where(id => id != req.MainTableId).Distinct().ToList();
            if (subIds.Count == 0)
                return BadRequest(new { message = "Danh sách bàn phụ không hợp lệ." });

            var subTables = await _context.Tables.Where(t => subIds.Contains(t.Id)).ToListAsync();
            if (subTables.Count != subIds.Count)
                return NotFound(new { message = "Một số bàn phụ không tồn tại." });

            foreach (var sub in subTables)
            {
                if (sub.MergedWithTableId.HasValue && sub.MergedWithTableId != mainTable.Id)
                    return BadRequest(new { message = $"{sub.TableNumber} đã được ghép với bàn khác." });

                sub.MergedWithTableId = mainTable.Id;
                sub.Status = mainTable.Status;
            }

            await _context.SaveChangesAsync();

            var totalCapacity = mainTable.Capacity + subTables.Sum(s => s.Capacity);

            return Ok(new
            {
                message = $"Đã ghép {string.Join(", ", subTables.Select(s => s.TableNumber))} vào {mainTable.TableNumber}.",
                mainTableId = mainTable.Id,
                effectiveCapacity = totalCapacity,
                status = mainTable.Status
            });
        }

        // POST /api/Tables/unmerge/{mainTableId}
        [HttpPost("unmerge/{mainTableId}")]
        public async Task<IActionResult> UnmergeTables(int mainTableId)
        {
            var mainTable = await _context.Tables.FindAsync(mainTableId);
            if (mainTable == null)
                return NotFound(new { message = "Không tìm thấy bàn chính." });

            var subTables = await _context.Tables
                .Where(t => t.MergedWithTableId == mainTableId)
                .ToListAsync();

            if (subTables.Count == 0)
                return BadRequest(new { message = $"{mainTable.TableNumber} hiện không có bàn phụ nào đang ghép." });

            foreach (var sub in subTables)
            {
                sub.MergedWithTableId = null;
                sub.Status = "Available";
            }

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = $"Đã tách {subTables.Count} bàn phụ khỏi {mainTable.TableNumber}.",
                mainTableId = mainTable.Id,
                releasedTableIds = subTables.Select(s => s.Id).ToList()
            });
        }

        // POST /api/Tables/unmerge-all/{mainTableId}
        [HttpPost("unmerge-all/{mainTableId}")]
        public Task<IActionResult> UnmergeAllTables(int mainTableId) => UnmergeTables(mainTableId);

        // POST /api/Tables/unmerge-single/{subTableId}
        [HttpPost("unmerge-single/{subTableId}")]
        public async Task<IActionResult> UnmergeSingleTable(int subTableId)
        {
            var subTable = await _context.Tables.FindAsync(subTableId);
            if (subTable == null)
                return NotFound(new { message = "Không tìm thấy bàn phụ." });

            if (!subTable.MergedWithTableId.HasValue)
                return BadRequest(new { message = $"{subTable.TableNumber} hiện không ghép với bàn nào." });

            int mainTableId = subTable.MergedWithTableId.Value;
            var mainTable = await _context.Tables.FindAsync(mainTableId);

            subTable.MergedWithTableId = null;
            subTable.Status = "Available";
            await _context.SaveChangesAsync();

            var remainingSubs = await _context.Tables
                .Where(t => t.MergedWithTableId == mainTableId)
                .ToListAsync();

            int effectiveCapacity = (mainTable?.Capacity ?? 0) + remainingSubs.Sum(s => s.Capacity);

            return Ok(new
            {
                message = $"Đã tách {subTable.TableNumber} khỏi {mainTable?.TableNumber ?? "Bàn chính"}!",
                subTableId = subTable.Id,
                mainTableId,
                effectiveCapacity,
                remainingSubTableIds = remainingSubs.Select(s => s.Id).ToList()
            });
        }

        // POST /api/Tables/unmerge-selected
        [HttpPost("unmerge-selected")]
        public async Task<IActionResult> UnmergeSelectedTables([FromBody] MergeTablesRequest req)
        {
            if (req.SubTableIds == null || req.SubTableIds.Count == 0)
                return BadRequest(new { message = "Vui lòng chọn ít nhất 1 bàn phụ để tách." });

            var mainTable = await _context.Tables.FindAsync(req.MainTableId);
            if (mainTable == null)
                return NotFound(new { message = "Không tìm thấy bàn chính." });

            var toDetach = await _context.Tables
                .Where(t => t.MergedWithTableId == req.MainTableId && req.SubTableIds.Contains(t.Id))
                .ToListAsync();

            if (toDetach.Count == 0)
                return BadRequest(new { message = "Không tìm thấy bàn phụ hợp lệ để tách." });

            foreach (var sub in toDetach)
            {
                sub.MergedWithTableId = null;
                sub.Status = "Available";
            }
            await _context.SaveChangesAsync();

            var remainingSubs = await _context.Tables
                .Where(t => t.MergedWithTableId == req.MainTableId)
                .ToListAsync();

            return Ok(new
            {
                message = $"Đã tách {string.Join(", ", toDetach.Select(s => s.TableNumber))} khỏi {mainTable.TableNumber}!",
                mainTableId = mainTable.Id,
                effectiveCapacity = mainTable.Capacity + remainingSubs.Sum(s => s.Capacity),
                releasedTableIds = toDetach.Select(s => s.Id).ToList()
            });
        }

        // POST /api/Tables/transfer
        [HttpPost("transfer")]
        public async Task<IActionResult> TransferTable([FromBody] TransferTableRequest req)
        {
            if (req.FromTableId == req.ToTableId)
                return BadRequest(new { message = "Bàn chuyển đi và bàn chuyển đến phải khác nhau." });

            var fromTable = await _context.Tables.FindAsync(req.FromTableId);
            var toTable = await _context.Tables.FindAsync(req.ToTableId);

            if (fromTable == null || toTable == null)
                return NotFound(new { message = "Không tìm thấy bàn nguồn hoặc bàn đích." });

            if (toTable.Status != "Available" || toTable.MergedWithTableId.HasValue)
                return BadRequest(new { message = $"{toTable.TableNumber} hiện không trống để chuyển bàn." });

            // Move active reservations
            var activeReservations = await _context.TableReservations
                .Where(r => r.TableId == fromTable.Id && (r.Status == "Pending" || r.Status == "Confirmed" || r.Status == "Reserved" || r.Status == "CheckedIn"))
                .ToListAsync();
            foreach (var res in activeReservations)
            {
                res.TableId = toTable.Id;
            }

            // Move open DineIn orders matching fromTable
            var openOrders = await _context.Orders
                .Where(o => o.OrderType == "DineIn" && o.OrderStatus != "Completed" && o.OrderStatus != "Cancelled")
                .ToListAsync();

            var resIds = activeReservations.Select(r => r.Id).ToHashSet();
            foreach (var ord in openOrders)
            {
                bool matchesFrom = (ord.TableReservationId.HasValue && resIds.Contains(ord.TableReservationId.Value))
                    || (!string.IsNullOrEmpty(ord.Note) && (
                        ord.Note.Contains($"[{fromTable.TableNumber}]", StringComparison.OrdinalIgnoreCase)
                        || ord.Note.Contains($"[BÀN {fromTable.TableNumber}]", StringComparison.OrdinalIgnoreCase)
                        || ord.Note.Contains($"Bàn: {fromTable.TableNumber}", StringComparison.OrdinalIgnoreCase)
                        || ord.Note.Contains($"TableId:{fromTable.Id}]", StringComparison.OrdinalIgnoreCase)
                    ));

                if (matchesFrom && !string.IsNullOrEmpty(ord.Note))
                {
                    ord.Note = ord.Note
                        .Replace($"[BÀN {fromTable.TableNumber}]", $"[BÀN {toTable.TableNumber}]", StringComparison.OrdinalIgnoreCase)
                        .Replace($"[{fromTable.TableNumber}]", $"[{toTable.TableNumber}]", StringComparison.OrdinalIgnoreCase)
                        .Replace($"Bàn: {fromTable.TableNumber}", $"Bàn: {toTable.TableNumber}", StringComparison.OrdinalIgnoreCase)
                        .Replace($"TableId:{fromTable.Id}]", $"TableId:{toTable.Id}]", StringComparison.OrdinalIgnoreCase);
                    ord.UpdatedAt = TimeHelper.GetVietnamNow();
                }
            }

            toTable.Status = fromTable.Status == "Available" ? "Occupied" : fromTable.Status;
            fromTable.Status = "Available";

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = $"Đã chuyển khách & đơn hàng từ {fromTable.TableNumber} sang {toTable.TableNumber}.",
                fromTableId = fromTable.Id,
                toTableId = toTable.Id,
                toStatus = toTable.Status
            });
        }
    }
}
