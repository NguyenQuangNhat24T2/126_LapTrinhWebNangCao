using GrowViet.Services;
using Microsoft.AspNetCore.Mvc;

namespace GrowViet.Controllers
{
    [Route("api/ml")]
    [ApiController]
    public class MlRecommendationController : ControllerBase
    {
        private readonly FoodRecommendationMlService _mlService;

        public MlRecommendationController(FoodRecommendationMlService mlService)
        {
            _mlService = mlService;
        }

        /// <summary>
        /// Gợi ý & xếp hạng món ăn cá nhân hóa bằng ML.NET (K-Means Clustering + SDCA Regression).
        /// </summary>
        [HttpGet("recommend")]
        public async Task<IActionResult> Recommend(
            [FromQuery] double calories = 2000,
            [FromQuery] double protein = 130,
            [FromQuery] double carbs = 220,
            [FromQuery] double fat = 55,
            [FromQuery] double maxMealCalories = 650,
            [FromQuery] string goal = "duy-tri",
            [FromQuery] int top = 12)
        {
            var result = await _mlService.RecommendAsync(calories, protein, carbs, fat, maxMealCalories, goal, top);
            return Ok(result);
        }

        /// <summary>
        /// Lấy thông tin mô hình ML.NET (thuật toán, thời điểm train, R2, RMSE, AverageDistance, thống kê cụm).
        /// </summary>
        [HttpGet("model-info")]
        public async Task<IActionResult> GetModelInfo()
        {
            var info = await _mlService.GetModelInfoAsync();
            return Ok(info);
        }

        /// <summary>
        /// Huấn luyện lại nóng cả 2 mô hình ML.NET từ dữ liệu mới nhất trong SQL Server.
        /// </summary>
        [HttpPost("retrain")]
        public async Task<IActionResult> Retrain()
        {
            var info = await _mlService.RetrainAsync();
            return Ok(new
            {
                message = "Đã huấn luyện lại mô hình ML.NET (K-Means + SDCA Regression) thành công!",
                modelInfo = info
            });
        }
    }
}
