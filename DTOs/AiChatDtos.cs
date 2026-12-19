namespace GrowViet.DTOs
{
    public class AiChatHistoryItemDto
    {
        public string Role { get; set; } = "user";
        public string Text { get; set; } = string.Empty;
    }

    public class AiChatRequestDto
    {
        public string Message { get; set; } = string.Empty;
        public List<AiChatHistoryItemDto>? History { get; set; }
    }

    public class AiChatResponseDto
    {
        public string Reply { get; set; } = string.Empty;
        public string Source { get; set; } = "fallback";
        public string? Model { get; set; }
        public bool UsedFallback { get; set; }
        public string? Reason { get; set; }
    }

    public class AiChatStatusDto
    {
        public bool Configured { get; set; }
        public string? Model { get; set; }
        public string Note { get; set; } = string.Empty;
    }
}
