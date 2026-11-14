namespace GrowViet.DTOs
{
    public class SendMessageDto
    {
        public string Content { get; set; } = "";
    }

    public class AdminReplyDto
    {
        public int UserId { get; set; }
        public string Content { get; set; } = "";
    }
}

