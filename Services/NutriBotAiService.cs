using GrowViet.Data;
using GrowViet.DTOs;
using GrowViet.Helpers;
using Microsoft.EntityFrameworkCore;
using System.Text;
using System.Text.Json;

namespace GrowViet.Services
{
    public class NutriBotAiService
    {
        private readonly GrowVietDbContext _context;
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly IConfiguration _config;
        private readonly ILogger<NutriBotAiService> _logger;

        public NutriBotAiService(
            GrowVietDbContext context,
            IHttpClientFactory httpClientFactory,
            IConfiguration config,
            ILogger<NutriBotAiService> logger)
        {
            _context = context;
            _httpClientFactory = httpClientFactory;
            _config = config;
            _logger = logger;
        }

        private (string ApiKey, string Model, string BaseUrl, int TimeoutSeconds, int MaxHistory) ReadGeminiSettings()
        {
            var section = _config.GetSection("Gemini");
            string apiKey = (section["ApiKey"] ?? "").Trim();
            string model = (section["Model"] ?? "").Trim();
            string baseUrl = (section["BaseUrl"] ?? "https://generativelanguage.googleapis.com/v1beta/models").Trim().TrimEnd('/');
            int timeout = int.TryParse(section["TimeoutSeconds"], out var t) && t > 0 ? t : 15;
            int maxHistory = int.TryParse(section["MaxHistoryMessages"], out var mh) && mh > 0 ? mh : 6;
            return (apiKey, model, baseUrl, timeout, maxHistory);
        }

        private static bool IsPlaceholderOrEmpty(string value)
        {
            if (string.IsNullOrWhiteSpace(value)) return true;
            return value.Contains("YOUR_GEMINI", StringComparison.OrdinalIgnoreCase)
                || value.Contains("PLACEHOLDER", StringComparison.OrdinalIgnoreCase);
        }

        public AiChatStatusDto GetStatus()
        {
            var (apiKey, model, _, _, _) = ReadGeminiSettings();
            bool hasKey = !IsPlaceholderOrEmpty(apiKey);
            bool hasModel = !IsPlaceholderOrEmpty(model);
            bool configured = hasKey && hasModel;

            return new AiChatStatusDto
            {
                Configured = configured,
                Model = hasModel ? model : null,
                Note = configured
                    ? "Gemini AI đã sẵn sàng kết hợp ngữ cảnh SQL Server."
                    : "Chưa cấu hình Gemini:ApiKey hoặc Gemini:Model — đang chạy ở chế độ fallback cục bộ an toàn."
            };
        }

        public async Task<AiChatResponseDto> AskAsync(AiChatRequestDto request, int? authenticatedUserId)
        {
            string message = (request.Message ?? "").Trim();
            var (apiKey, model, baseUrl, timeoutSeconds, maxHistory) = ReadGeminiSettings();

            if (IsPlaceholderOrEmpty(apiKey) || IsPlaceholderOrEmpty(model))
            {
                string fallbackReply = await GenerateLocalFallbackReplyAsync(message, authenticatedUserId);
                return new AiChatResponseDto
                {
                    Reply = fallbackReply,
                    Source = "fallback",
                    Model = null,
                    UsedFallback = true,
                    Reason = "Gemini API key hoặc Model chưa được cấu hình."
                };
            }

            try
            {
                string ragContext = await BuildRagContextAsync(authenticatedUserId);
                string systemInstruction = BuildSystemPrompt(ragContext);

                var contents = new List<object>();
                if (request.History != null && request.History.Count > 0)
                {
                    foreach (var item in request.History.TakeLast(maxHistory))
                    {
                        if (string.IsNullOrWhiteSpace(item.Text)) continue;
                        string role = string.Equals(item.Role, "model", StringComparison.OrdinalIgnoreCase)
                            || string.Equals(item.Role, "assistant", StringComparison.OrdinalIgnoreCase)
                            ? "model"
                            : "user";
                        contents.Add(new
                        {
                            role,
                            parts = new[] { new { text = item.Text.Trim() } }
                        });
                    }
                }

                contents.Add(new
                {
                    role = "user",
                    parts = new[] { new { text = message } }
                });

                var payload = new
                {
                    system_instruction = new
                    {
                        parts = new[] { new { text = systemInstruction } }
                    },
                    contents,
                    generationConfig = new
                    {
                        temperature = 0.4,
                        maxOutputTokens = 650
                    }
                };

                string endpoint = $"{baseUrl}/{model}:generateContent";
                using var httpReq = new HttpRequestMessage(HttpMethod.Post, endpoint);
                httpReq.Headers.Add("x-goog-api-key", apiKey);
                httpReq.Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");

                var client = _httpClientFactory.CreateClient();
                client.Timeout = TimeSpan.FromSeconds(timeoutSeconds);

                using var httpRes = await client.SendAsync(httpReq);
                string rawBody = await httpRes.Content.ReadAsStringAsync();

                if (!httpRes.IsSuccessStatusCode)
                {
                    _logger.LogWarning("Gemini API returned HTTP {StatusCode}. Falling back to local NutriBot.", (int)httpRes.StatusCode);
                    string fallbackReply = await GenerateLocalFallbackReplyAsync(message, authenticatedUserId);
                    return new AiChatResponseDto
                    {
                        Reply = fallbackReply,
                        Source = "fallback",
                        Model = model,
                        UsedFallback = true,
                        Reason = $"Gemini API HTTP {(int)httpRes.StatusCode}"
                    };
                }

                string? aiReply = ExtractGeminiText(rawBody);
                if (string.IsNullOrWhiteSpace(aiReply))
                {
                    string fallbackReply = await GenerateLocalFallbackReplyAsync(message, authenticatedUserId);
                    return new AiChatResponseDto
                    {
                        Reply = fallbackReply,
                        Source = "fallback",
                        Model = model,
                        UsedFallback = true,
                        Reason = "Không đọc được nội dung trả về từ Gemini."
                    };
                }

                return new AiChatResponseDto
                {
                    Reply = aiReply.Trim(),
                    Source = "gemini",
                    Model = model,
                    UsedFallback = false,
                    Reason = null
                };
            }
            catch (TaskCanceledException)
            {
                _logger.LogWarning("Gemini API timed out. Falling back to local NutriBot.");
                string fallbackReply = await GenerateLocalFallbackReplyAsync(message, authenticatedUserId);
                return new AiChatResponseDto
                {
                    Reply = fallbackReply,
                    Source = "fallback",
                    Model = model,
                    UsedFallback = true,
                    Reason = "Gemini API quá thời gian chờ."
                };
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Gemini API error. Falling back to local NutriBot.");
                string fallbackReply = await GenerateLocalFallbackReplyAsync(message, authenticatedUserId);
                return new AiChatResponseDto
                {
                    Reply = fallbackReply,
                    Source = "fallback",
                    Model = model,
                    UsedFallback = true,
                    Reason = "Lỗi kết nối dịch vụ AI."
                };
            }
        }

        private static string? ExtractGeminiText(string json)
        {
            try
            {
                using var doc = JsonDocument.Parse(json);
                if (!doc.RootElement.TryGetProperty("candidates", out var candidates) || candidates.GetArrayLength() == 0)
                    return null;

                var first = candidates[0];
                if (!first.TryGetProperty("content", out var content)) return null;
                if (!content.TryGetProperty("parts", out var parts) || parts.GetArrayLength() == 0) return null;

                var sb = new StringBuilder();
                foreach (var part in parts.EnumerateArray())
                {
                    if (part.TryGetProperty("text", out var textProp))
                    {
                        sb.Append(textProp.GetString());
                    }
                }
                return sb.ToString();
            }
            catch
            {
                return null;
            }
        }

        private async Task<string> BuildRagContextAsync(int? authenticatedUserId)
        {
            var sb = new StringBuilder();

            // a) Thực đơn hiện có (Foods còn bán)
            var foods = await _context.Foods
                .AsNoTracking()
                .Include(f => f.Category)
                .Where(f => f.IsAvailable)
                .OrderBy(f => f.Id)
                .Take(35)
                .Select(f => new
                {
                    f.Name,
                    Category = f.Category != null ? f.Category.Name : "EatClean",
                    f.Price,
                    f.Calories,
                    f.Protein,
                    f.Carbs,
                    f.Fat
                })
                .ToListAsync();

            sb.AppendLine("[THỰC ĐƠN HIỆN CÓ TRONG CƠ SỞ DỮ LIỆU]");
            foreach (var f in foods)
            {
                sb.AppendLine($"- {f.Name} ({f.Category}) | Giá: {f.Price:N0}đ | {f.Calories:0} Kcal | P:{f.Protein:0}g C:{f.Carbs:0}g F:{f.Fat:0}g");
            }

            // b) Gói ăn định kỳ (MealPlans)
            var plans = await _context.MealPlans
                .AsNoTracking()
                .Where(p => p.IsActive)
                .OrderBy(p => p.Id)
                .Take(10)
                .ToListAsync();

            if (plans.Count > 0)
            {
                sb.AppendLine("\n[GÓI ĂN ĐỊNH KỲ]");
                foreach (var p in plans)
                {
                    sb.AppendLine($"- {p.Name} | {p.DurationDays} ngày ({p.MealsPerDay} bữa/ngày, ~{p.CaloriesPerDay:0} Kcal/ngày) | Giá: {p.Price:N0}đ | Mục tiêu: {p.Goal}");
                }
            }

            // c) Thông tin cá nhân & tối đa 3 đơn gần nhất của user đang đăng nhập (chỉ đọc từ Claims)
            if (authenticatedUserId.HasValue)
            {
                var user = await _context.Users
                    .AsNoTracking()
                    .FirstOrDefaultAsync(u => u.Id == authenticatedUserId.Value);

                if (user != null)
                {
                    sb.AppendLine("\n[HỒ SƠ KHÁCH HÀNG ĐANG ĐĂNG NHẬP]");
                    sb.AppendLine($"- Họ tên: {user.FullName} | Giới tính: {user.Gender} | Chiều cao: {(user.Height.HasValue ? user.Height + " cm" : "Chưa cập nhật")} | Cân nặng: {(user.Weight.HasValue ? user.Weight + " kg" : "Chưa cập nhật")} | Vận động: {user.ActivityLevel}");

                    var latestOrders = await _context.Orders
                        .AsNoTracking()
                        .Include(o => o.OrderDetails).ThenInclude(od => od.Food)
                        .Where(o => o.UserId == authenticatedUserId.Value)
                        .OrderByDescending(o => o.CreatedAt)
                        .Take(3)
                        .ToListAsync();

                    if (latestOrders.Count > 0)
                    {
                        var addrIds = latestOrders.Where(o => o.DeliveryAddressId.HasValue).Select(o => o.DeliveryAddressId!.Value).Distinct().ToList();
                        var addrDict = await _context.Addresses.AsNoTracking().Where(a => addrIds.Contains(a.Id)).ToDictionaryAsync(a => a.Id);

                        sb.AppendLine("\n[3 ĐƠN HÀNG GẦN NHẤT CỦA KHÁCH HÀNG]");
                        foreach (var ord in latestOrders)
                        {
                            string addr = ord.DeliveryAddressId.HasValue && addrDict.TryGetValue(ord.DeliveryAddressId.Value, out var a)
                                ? AddressHelper.FormatCleanAddress(a)
                                : "Tại quán / Mặc định";
                            int itemCount = ord.OrderDetails?.Sum(d => d.Quantity) ?? 0;
                            sb.AppendLine($"- #DH{ord.Id:D5} | Trạng thái: {ord.OrderStatus} | TT: {ord.PaymentStatus} | Tổng: {ord.TotalAmount:N0}đ | Số món: {itemCount} | Địa chỉ: {addr}");
                        }
                    }
                    else
                    {
                        sb.AppendLine("\n[ĐƠN HÀNG]: Khách hàng chưa có đơn hàng nào.");
                    }
                }
            }
            else
            {
                sb.AppendLine("\n[KHÁCH HÀNG]: Khách chưa đăng nhập (không có dữ liệu đơn hàng cá nhân).");
            }

            return sb.ToString();
        }

        private static string BuildSystemPrompt(string ragContext)
        {
            return $@"Bạn là Trợ Lý AI NutriBot của hệ thống ẩm thực dinh dưỡng NutriBite (Đà Nẵng).

KIẾN THỨC VẬN HÀNH NUTRIBITE:
- Quy trình đặt hàng trên web: Chọn món từ thực đơn (menu.html) -> Thêm vào giỏ hàng (cart.html) -> Thanh toán (checkout.html) -> Theo dõi đơn hàng (orders.html hoặc profile.html).
- Công cụ tính TDEE & Macro ở trang chủ (index.html) tính nhu cầu Calo/Macro hàng ngày rồi chuyển sang trang gợi ý món thông minh bằng ML.NET (recommendations.html).
- Gói ăn định kỳ 7/14/30 ngày đăng ký tại meal-plans.html.
- Đặt bàn dùng tại quán: Khách vui lòng gọi Hotline cửa hàng 1900 6868 để quản lý (Manager) xếp bàn trực tiếp, hiện không có trang tự đặt bàn online.
- Trạm Bếp Central: 123 Nguyễn Văn Linh, Quận Hải Châu, TP. Đà Nẵng.

QUY TẮC TRẢ LỜI:
1. Trả lời bằng tiếng Việt tự nhiên, ngắn gọn, thân thiện, dễ đọc trong khung chat nhỏ (có thể dùng **in đậm** và xuống dòng gọn gàng).
2. Phân biệt rõ câu hỏi 'cách đặt hàng / hướng dẫn' với câu hỏi 'kiểm tra / tra cứu đơn hàng của tôi'. Chỉ nêu thông tin đơn hàng khi khách hỏi kiểm tra đơn của họ.
3. Chỉ sử dụng tên món, giá bán, Kcal/Macro, gói ăn và đơn hàng có trong NGỮ CẢNH DỮ LIỆU dưới đây. Nếu thông tin không có trong ngữ cảnh, hãy nói rõ chứ tuyệt đối không tự bịa số liệu hay chính sách.
4. Nếu câu hỏi hoàn toàn ngoài phạm vi dinh dưỡng / ẩm thực / NutriBite, hãy từ chối lịch sự và hướng khách về chủ đề thực đơn hoặc sức khỏe.

NGỮ CẢNH DỮ LIỆU THẬT TỪ SQL SERVER:
{ragContext}";
        }

        private async Task<string> GenerateLocalFallbackReplyAsync(string message, int? authenticatedUserId)
        {
            string lower = message.ToLowerInvariant();

            // 1. Phân biệt rõ ý định hỏi HƯỚNG DẪN ĐẶT HÀNG
            if (lower.Contains("cách đặt") || lower.Contains("hướng dẫn đặt") || lower.Contains("làm sao đặt") || lower.Contains("mua hàng"))
            {
                return "**Hướng dẫn đặt món trên NutriBite:**\n" +
                       "1️⃣ Chọn món chuẩn Macro tại **Thực đơn** (`menu.html`) hoặc dùng **Tính TDEE** ở Trang chủ để nhận gợi ý ML.NET (`recommendations.html`).\n" +
                       "2️⃣ Bấm **Thêm vào giỏ** và kiểm tra tại `cart.html`.\n" +
                       "3️⃣ Sang `checkout.html` chọn địa chỉ & phương thức thanh toán.\n" +
                       "4️⃣ Theo dõi tiến độ chế biến & giao hàng tại `orders.html`.";
            }

            // 2. Đặt bàn tại quán -> gọi hotline
            if (lower.Contains("đặt bàn") || lower.Contains("tại quán") || lower.Contains("giữ bàn"))
            {
                return "🍽️ Hiện NutriBite không hỗ trợ tự đặt bàn online. Để **đặt bàn dùng tại quán**, bạn vui lòng gọi **Hotline cửa hàng 1900 6868** để Quản lý giữ bàn trực tiếp cho bạn nhé!";
            }

            // 3. Kiểm tra / tra cứu đơn hàng của tôi
            if (lower.Contains("đơn hàng") || lower.Contains("kiểm tra đơn") || lower.Contains("tra cứu"))
            {
                if (!authenticatedUserId.HasValue)
                {
                    return "📦 Để kiểm tra đơn hàng của bạn, vui lòng **đăng nhập** tài khoản NutriBite trước nhé! Sau khi đăng nhập bạn cũng có thể xem chi tiết tại `orders.html`.";
                }

                var latest = await _context.Orders
                    .AsNoTracking()
                    .Include(o => o.OrderDetails)
                    .Where(o => o.UserId == authenticatedUserId.Value)
                    .OrderByDescending(o => o.CreatedAt)
                    .Take(3)
                    .ToListAsync();

                if (latest.Count == 0)
                    return "📦 Bạn chưa có đơn hàng nào trên hệ thống NutriBite. Hãy chọn món tại `menu.html` để đặt bữa ăn đầu tiên nhé!";

                var sb = new StringBuilder("📦 **Đơn hàng gần nhất của bạn:**\n");
                foreach (var o in latest)
                {
                    int qty = o.OrderDetails?.Sum(d => d.Quantity) ?? 0;
                    sb.AppendLine($"• **#DH{o.Id:D5}** ({qty} món) — **{o.TotalAmount:N0} đ** | Trạng thái: **{o.OrderStatus}**");
                }
                return sb.ToString().Trim();
            }

            // 4. Tư vấn món giảm mỡ / tăng cơ / thực đơn từ DB thật
            if (lower.Contains("giảm mỡ") || lower.Contains("giảm cân") || lower.Contains("tăng cơ") || lower.Contains("thực đơn") || lower.Contains("gợi ý"))
            {
                bool highProtein = lower.Contains("tăng cơ");
                var query = _context.Foods.AsNoTracking().Where(f => f.IsAvailable);
                var dishes = highProtein
                    ? await query.OrderByDescending(f => f.Protein).Take(3).ToListAsync()
                    : await query.OrderBy(f => f.Calories).Take(3).ToListAsync();

                if (dishes.Count > 0)
                {
                    string title = highProtein ? "💪 **Món giàu đạm hỗ trợ tăng cơ từ thực đơn:**" : "🥗 **Món nhẹ Calo hỗ trợ giảm mỡ từ thực đơn:**";
                    var sb = new StringBuilder(title + "\n");
                    foreach (var d in dishes)
                    {
                        sb.AppendLine($"• **{d.Name}** — {d.Price:N0} đ ({d.Calories:0} Kcal • P:{d.Protein:0}g C:{d.Carbs:0}g F:{d.Fat:0}g)");
                    }
                    sb.Append("Bạn có thể tính TDEE ở Trang chủ để xem gợi ý chi tiết tại `recommendations.html`!");
                    return sb.ToString();
                }
            }

            // 5. Gói ăn định kỳ
            if (lower.Contains("gói ăn") || lower.Contains("meal plan") || lower.Contains("định kỳ"))
            {
                var plans = await _context.MealPlans.AsNoTracking().Where(p => p.IsActive).Take(3).ToListAsync();
                if (plans.Count > 0)
                {
                    var sb = new StringBuilder("📅 **Các gói ăn định kỳ tại NutriBite:**\n");
                    foreach (var p in plans)
                    {
                        sb.AppendLine($"• **{p.Name}** ({p.DurationDays} ngày) — **{p.Price:N0} đ**");
                    }
                    sb.Append("Xem lịch giao & đặt gói tại `meal-plans.html`.");
                    return sb.ToString();
                }
            }

            // 6. TDEE & Macro
            if (lower.Contains("tdee") || lower.Contains("macro") || lower.Contains("calo"))
            {
                return "⚖️ Bạn có thể dùng **Công cụ tính TDEE & Macro** ngay ở Trang chủ (`index.html`), sau đó bấm **Áp dụng** để hệ thống ML.NET đề xuất thực đơn cá nhân hóa tại `recommendations.html` nhé!";
            }

            return "🤖 Xin chào! Tôi là **NutriBot**. Bạn có thể hỏi tôi về **thực đơn chuẩn Macro**, **cách đặt hàng**, **gói ăn định kỳ**, **đặt bàn qua Hotline 1900 6868** hoặc **kiểm tra đơn hàng của bạn**!";
        }
    }
}
