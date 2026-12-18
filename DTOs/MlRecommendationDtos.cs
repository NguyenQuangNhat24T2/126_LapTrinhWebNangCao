namespace GrowViet.DTOs
{
    public class MlRecommendedFoodDto
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string CategoryName { get; set; } = string.Empty;
        public decimal Price { get; set; }
        public string ImageUrl { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public double Calories { get; set; }
        public double Protein { get; set; }
        public double Carbs { get; set; }
        public double Fat { get; set; }
        public bool IsAvailable { get; set; }
        public double MlMatchScore { get; set; }
        public uint ClusterId { get; set; }
        public string ClusterName { get; set; } = string.Empty;
        public string Reason { get; set; } = string.Empty;
    }

    public class MlModelMetricsDto
    {
        public double RSquared { get; set; }
        public double RootMeanSquaredError { get; set; }
        public double AverageDistance { get; set; }
    }

    public class MlClusterStatDto
    {
        public uint ClusterId { get; set; }
        public string ClusterName { get; set; } = string.Empty;
        public int FoodCount { get; set; }
    }

    public class MlModelInfoDto
    {
        public string ClusteringAlgorithm { get; set; } = "ML.NET K-Means (MinMax Normalized)";
        public string RegressionAlgorithm { get; set; } = "ML.NET SDCA Regression";
        public DateTime TrainedAt { get; set; }
        public int TotalFoodSamples { get; set; }
        public int TotalRegressionSamples { get; set; }
        public MlModelMetricsDto Metrics { get; set; } = new();
        public List<MlClusterStatDto> ClusterStats { get; set; } = new();
        public bool ModelFilesSaved { get; set; }
    }

    public class MlRecommendationResponseDto
    {
        public List<MlRecommendedFoodDto> Recommendations { get; set; } = new();
        public double AverageMatchScore { get; set; }
        public int TotalAnalyzedFoods { get; set; }
        public MlModelInfoDto ModelInfo { get; set; } = new();
    }
}
