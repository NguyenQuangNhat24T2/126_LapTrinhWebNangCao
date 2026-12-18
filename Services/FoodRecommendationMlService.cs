using GrowViet.Data;
using GrowViet.DTOs;
using GrowViet.Helpers;
using GrowViet.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.ML;
using Microsoft.ML.Data;

namespace GrowViet.Services
{
    public class FoodRecommendationMlService
    {
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly MLContext _mlContext;
        private readonly string _modelsDir;
        private readonly object _syncLock = new();

        private ITransformer? _kMeansModel;
        private ITransformer? _regressionModel;
        private Dictionary<uint, string> _clusterLabels = new();
        private List<FoodSnapshot> _foodSnapshots = new();
        private MlModelInfoDto _modelInfo = new();

        private sealed class FoodSnapshot
        {
            public int Id { get; set; }
            public string Name { get; set; } = string.Empty;
            public string CategoryName { get; set; } = "EatClean";
            public decimal Price { get; set; }
            public string ImageUrl { get; set; } = string.Empty;
            public string Description { get; set; } = string.Empty;
            public double Calories { get; set; }
            public double Protein { get; set; }
            public double Carbs { get; set; }
            public double Fat { get; set; }
            public bool IsAvailable { get; set; }
            public int OrderCount { get; set; }
            public double AvgRating { get; set; }
            public uint ClusterId { get; set; }
            public string ClusterName { get; set; } = "Cân bằng - EatClean";
        }

        private sealed class FoodClusterInput
        {
            public float Calories { get; set; }
            public float Protein { get; set; }
            public float Carbs { get; set; }
            public float Fat { get; set; }
            public float Price { get; set; }
        }

        private sealed class FoodClusterPrediction
        {
            [ColumnName("PredictedLabel")]
            public uint PredictedClusterId { get; set; }

            [ColumnName("Score")]
            public float[] Distances { get; set; } = Array.Empty<float>();
        }

        private sealed class FoodMatchInput
        {
            public float MaxMealCalories { get; set; }
            public float TargetProteinPerMeal { get; set; }
            public float TargetCarbsPerMeal { get; set; }
            public float TargetFatPerMeal { get; set; }
            public float FoodCalories { get; set; }
            public float FoodProtein { get; set; }
            public float FoodCarbs { get; set; }
            public float FoodFat { get; set; }
            public float CalorieDiffRatio { get; set; }
            public float ProteinDensity { get; set; }
            public float CalorieCompliance { get; set; }
            public float GoalWeightScore { get; set; }
            public float OrderPopularity { get; set; }
            public float AvgRating { get; set; }
            public float Label { get; set; }
        }

        private sealed class FoodMatchPrediction
        {
            [ColumnName("Score")]
            public float Score { get; set; }
        }

        public FoodRecommendationMlService(IServiceScopeFactory scopeFactory, IWebHostEnvironment env)
        {
            _scopeFactory = scopeFactory;
            _mlContext = new MLContext(seed: 42);
            _modelsDir = Path.Combine(env.ContentRootPath, "MlModels");
            Directory.CreateDirectory(_modelsDir);
        }

        public async Task<MlModelInfoDto> GetModelInfoAsync()
        {
            await EnsureTrainedAsync();
            lock (_syncLock)
            {
                return _modelInfo;
            }
        }

        public async Task<MlModelInfoDto> RetrainAsync()
        {
            using var scope = _scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<GrowVietDbContext>();

            var foods = await db.Foods
                .AsNoTracking()
                .Include(f => f.Category)
                .OrderBy(f => f.Id)
                .ToListAsync();

            var orderCounts = await db.OrderDetails
                .AsNoTracking()
                .GroupBy(od => od.FoodId)
                .Select(g => new { FoodId = g.Key, TotalQty = g.Sum(x => x.Quantity) })
                .ToDictionaryAsync(x => x.FoodId, x => x.TotalQty);

            var reviewRatings = await db.Reviews
                .AsNoTracking()
                .Where(r => r.FoodId.HasValue)
                .GroupBy(r => r.FoodId!.Value)
                .Select(g => new { FoodId = g.Key, Avg = g.Average(x => (double)x.Rating) })
                .ToDictionaryAsync(x => x.FoodId, x => x.Avg);

            int maxOrderCount = orderCounts.Values.DefaultIfEmpty(1).Max();

            var snapshots = foods.Select(f => new FoodSnapshot
            {
                Id = f.Id,
                Name = f.Name,
                CategoryName = f.Category?.Name ?? "EatClean",
                Price = f.Price,
                ImageUrl = f.ImageUrl ?? string.Empty,
                Description = f.Description ?? string.Empty,
                Calories = f.Calories,
                Protein = f.Protein,
                Carbs = f.Carbs,
                Fat = f.Fat,
                IsAvailable = f.IsAvailable,
                OrderCount = orderCounts.TryGetValue(f.Id, out var oc) ? oc : 0,
                AvgRating = reviewRatings.TryGetValue(f.Id, out var rt) ? rt : 4.6
            }).ToList();

            if (snapshots.Count == 0)
            {
                lock (_syncLock)
                {
                    _foodSnapshots = snapshots;
                    _modelInfo = new MlModelInfoDto
                    {
                        TrainedAt = TimeHelper.GetVietnamNow(),
                        TotalFoodSamples = 0,
                        TotalRegressionSamples = 0,
                        ModelFilesSaved = false
                    };
                    return _modelInfo;
                }
            }

            // 1. TRAIN K-MEANS CLUSTERING MODEL
            var clusterInputs = snapshots.Select(s => new FoodClusterInput
            {
                Calories = (float)s.Calories,
                Protein = (float)s.Protein,
                Carbs = (float)s.Carbs,
                Fat = (float)s.Fat,
                Price = (float)s.Price
            }).ToList();

            var clusterDataView = _mlContext.Data.LoadFromEnumerable(clusterInputs);
            int k = Math.Min(4, Math.Max(2, snapshots.Count));

            var clusterPipeline = _mlContext.Transforms
                .Concatenate("RawFeatures",
                    nameof(FoodClusterInput.Calories),
                    nameof(FoodClusterInput.Protein),
                    nameof(FoodClusterInput.Carbs),
                    nameof(FoodClusterInput.Fat),
                    nameof(FoodClusterInput.Price))
                .Append(_mlContext.Transforms.NormalizeMinMax("Features", "RawFeatures"))
                .Append(_mlContext.Clustering.Trainers.KMeans(featureColumnName: "Features", numberOfClusters: k));

            var kMeansModel = clusterPipeline.Fit(clusterDataView);
            var clusterPreds = kMeansModel.Transform(clusterDataView);
            var clusterMetrics = _mlContext.Clustering.Evaluate(clusterPreds, scoreColumnName: "Score", featureColumnName: "Features");

            var clusterPredEngine = _mlContext.Model.CreatePredictionEngine<FoodClusterInput, FoodClusterPrediction>(kMeansModel);
            foreach (var s in snapshots)
            {
                var pred = clusterPredEngine.Predict(new FoodClusterInput
                {
                    Calories = (float)s.Calories,
                    Protein = (float)s.Protein,
                    Carbs = (float)s.Carbs,
                    Fat = (float)s.Fat,
                    Price = (float)s.Price
                });
                s.ClusterId = pred.PredictedClusterId;
            }

            // Auto-label clusters based on centroid averages
            var clusterLabels = BuildClusterLabels(snapshots);
            foreach (var s in snapshots)
            {
                s.ClusterName = clusterLabels.TryGetValue(s.ClusterId, out var lbl) ? lbl : "Cân bằng - EatClean";
            }

            // 2. TRAIN SDCA REGRESSION MODEL
            var regressionSamples = BuildRegressionTrainingSet(snapshots, maxOrderCount);
            var regDataView = _mlContext.Data.LoadFromEnumerable(regressionSamples);
            var split = _mlContext.Data.TrainTestSplit(regDataView, testFraction: 0.2, seed: 42);

            var regPipeline = _mlContext.Transforms
                .Concatenate("RawFeatures",
                    nameof(FoodMatchInput.MaxMealCalories),
                    nameof(FoodMatchInput.TargetProteinPerMeal),
                    nameof(FoodMatchInput.TargetCarbsPerMeal),
                    nameof(FoodMatchInput.TargetFatPerMeal),
                    nameof(FoodMatchInput.FoodCalories),
                    nameof(FoodMatchInput.FoodProtein),
                    nameof(FoodMatchInput.FoodCarbs),
                    nameof(FoodMatchInput.FoodFat),
                    nameof(FoodMatchInput.CalorieDiffRatio),
                    nameof(FoodMatchInput.ProteinDensity),
                    nameof(FoodMatchInput.CalorieCompliance),
                    nameof(FoodMatchInput.GoalWeightScore),
                    nameof(FoodMatchInput.OrderPopularity),
                    nameof(FoodMatchInput.AvgRating))
                .Append(_mlContext.Transforms.NormalizeMinMax("Features", "RawFeatures"))
                .Append(_mlContext.Regression.Trainers.Sdca(
                    labelColumnName: nameof(FoodMatchInput.Label),
                    featureColumnName: "Features",
                    maximumNumberOfIterations: 200));

            var regressionModel = regPipeline.Fit(split.TrainSet);
            var testPredictions = regressionModel.Transform(split.TestSet);
            var regMetrics = _mlContext.Regression.Evaluate(testPredictions, labelColumnName: nameof(FoodMatchInput.Label), scoreColumnName: "Score");

            // Save .zip models locally
            bool saved = false;
            try
            {
                _mlContext.Model.Save(kMeansModel, clusterDataView.Schema, Path.Combine(_modelsDir, "food_kmeans.zip"));
                _mlContext.Model.Save(regressionModel, regDataView.Schema, Path.Combine(_modelsDir, "food_regression.zip"));
                saved = true;
            }
            catch
            {
                saved = false;
            }

            var clusterStats = snapshots
                .GroupBy(s => new { s.ClusterId, s.ClusterName })
                .Select(g => new MlClusterStatDto
                {
                    ClusterId = g.Key.ClusterId,
                    ClusterName = g.Key.ClusterName,
                    FoodCount = g.Count()
                })
                .OrderBy(c => c.ClusterId)
                .ToList();

            var info = new MlModelInfoDto
            {
                ClusteringAlgorithm = $"ML.NET K-Means (k={k}, MinMax Normalized)",
                RegressionAlgorithm = "ML.NET SDCA Regression (200 iters)",
                TrainedAt = TimeHelper.GetVietnamNow(),
                TotalFoodSamples = snapshots.Count,
                TotalRegressionSamples = regressionSamples.Count,
                Metrics = new MlModelMetricsDto
                {
                    RSquared = double.IsNaN(regMetrics.RSquared) ? 0 : Math.Round(regMetrics.RSquared, 4),
                    RootMeanSquaredError = double.IsNaN(regMetrics.RootMeanSquaredError) ? 0 : Math.Round(regMetrics.RootMeanSquaredError, 4),
                    AverageDistance = double.IsNaN(clusterMetrics.AverageDistance) ? 0 : Math.Round(clusterMetrics.AverageDistance, 4)
                },
                ClusterStats = clusterStats,
                ModelFilesSaved = saved
            };

            lock (_syncLock)
            {
                _kMeansModel = kMeansModel;
                _regressionModel = regressionModel;
                _clusterLabels = clusterLabels;
                _foodSnapshots = snapshots;
                _modelInfo = info;
            }

            return info;
        }

        public async Task<MlRecommendationResponseDto> RecommendAsync(
            double calories,
            double protein,
            double carbs,
            double fat,
            double maxMealCalories,
            string goal,
            int top = 12)
        {
            await EnsureTrainedAsync();

            ITransformer? regModel;
            List<FoodSnapshot> snapshots;
            MlModelInfoDto info;

            lock (_syncLock)
            {
                regModel = _regressionModel;
                snapshots = _foodSnapshots.ToList();
                info = _modelInfo;
            }

            if (regModel == null || snapshots.Count == 0)
            {
                return new MlRecommendationResponseDto { ModelInfo = info };
            }

            var predEngine = _mlContext.Model.CreatePredictionEngine<FoodMatchInput, FoodMatchPrediction>(regModel);
            int maxOrders = Math.Max(1, snapshots.Max(s => s.OrderCount));
            string normGoal = (goal ?? "duy-tri").Trim().ToLowerInvariant();
            double safeMaxCal = maxMealCalories > 0 ? maxMealCalories : Math.Clamp(calories / 3.0, 300, 850);

            var scored = new List<MlRecommendedFoodDto>();
            foreach (var f in snapshots.Where(s => s.IsAvailable))
            {
                var input = CreateFeatureRow(f, calories, protein, carbs, fat, safeMaxCal, normGoal, maxOrders, label: 0f);
                var prediction = predEngine.Predict(input);
                double matchPct = Math.Round(Math.Clamp((double)prediction.Score, 15.0, 99.5), 1);

                scored.Add(new MlRecommendedFoodDto
                {
                    Id = f.Id,
                    Name = f.Name,
                    CategoryName = f.CategoryName,
                    Price = f.Price,
                    ImageUrl = f.ImageUrl,
                    Description = f.Description,
                    Calories = f.Calories,
                    Protein = f.Protein,
                    Carbs = f.Carbs,
                    Fat = f.Fat,
                    IsAvailable = f.IsAvailable,
                    MlMatchScore = matchPct,
                    ClusterId = f.ClusterId,
                    ClusterName = f.ClusterName,
                    Reason = BuildReason(f, safeMaxCal, normGoal)
                });
            }

            var topList = scored
                .OrderByDescending(x => x.MlMatchScore)
                .ThenBy(x => Math.Abs(x.Calories - safeMaxCal * 0.85))
                .Take(Math.Clamp(top, 1, 50))
                .ToList();

            double avgScore = topList.Count > 0 ? Math.Round(topList.Average(x => x.MlMatchScore), 1) : 0;

            return new MlRecommendationResponseDto
            {
                Recommendations = topList,
                AverageMatchScore = avgScore,
                TotalAnalyzedFoods = snapshots.Count(s => s.IsAvailable),
                ModelInfo = info
            };
        }

        private async Task EnsureTrainedAsync()
        {
            bool needsTrain;
            lock (_syncLock)
            {
                needsTrain = _kMeansModel == null || _regressionModel == null;
            }
            if (needsTrain)
            {
                await RetrainAsync();
            }
        }

        private static Dictionary<uint, string> BuildClusterLabels(List<FoodSnapshot> snapshots)
        {
            var stats = snapshots
                .GroupBy(s => s.ClusterId)
                .Select(g => new
                {
                    ClusterId = g.Key,
                    AvgCal = g.Average(x => x.Calories),
                    AvgProtein = g.Average(x => x.Protein),
                    ProteinRatio = g.Average(x => x.Protein / Math.Max(1.0, x.Calories))
                })
                .ToList();

            var labels = new Dictionary<uint, string>();
            var used = new HashSet<uint>();

            var lowCal = stats.OrderBy(s => s.AvgCal).FirstOrDefault();
            if (lowCal != null) { labels[lowCal.ClusterId] = "Giảm mỡ - Low Cal"; used.Add(lowCal.ClusterId); }

            var highPro = stats.Where(s => !used.Contains(s.ClusterId)).OrderByDescending(s => s.ProteinRatio).FirstOrDefault();
            if (highPro != null) { labels[highPro.ClusterId] = "Tăng cơ - High Protein"; used.Add(highPro.ClusterId); }

            var highCal = stats.Where(s => !used.Contains(s.ClusterId)).OrderByDescending(s => s.AvgCal).FirstOrDefault();
            if (highCal != null) { labels[highCal.ClusterId] = "Năng lượng cao"; used.Add(highCal.ClusterId); }

            foreach (var s in stats.Where(x => !used.Contains(x.ClusterId)))
            {
                labels[s.ClusterId] = "Cân bằng - EatClean";
            }

            return labels;
        }

        private static List<FoodMatchInput> BuildRegressionTrainingSet(List<FoodSnapshot> snapshots, int maxOrderCount)
        {
            var samples = new List<FoodMatchInput>();
            var profiles = new[]
            {
                (Cal: 1550.0, P: 115.0, C: 150.0, F: 45.0, MaxMeal: 500.0, Goal: "giam-mo"),
                (Cal: 1800.0, P: 130.0, C: 180.0, F: 50.0, MaxMeal: 600.0, Goal: "giam-mo"),
                (Cal: 2600.0, P: 170.0, C: 300.0, F: 75.0, MaxMeal: 850.0, Goal: "tang-co"),
                (Cal: 2300.0, P: 155.0, C: 260.0, F: 65.0, MaxMeal: 760.0, Goal: "tang-co"),
                (Cal: 1950.0, P: 120.0, C: 220.0, F: 55.0, MaxMeal: 650.0, Goal: "eat-clean"),
                (Cal: 2100.0, P: 130.0, C: 240.0, F: 60.0, MaxMeal: 700.0, Goal: "duy-tri")
            };

            foreach (var p in profiles)
            {
                foreach (var f in snapshots)
                {
                    float label = ComputeTargetLabel(f, p.MaxMeal, p.Goal, maxOrderCount);
                    samples.Add(CreateFeatureRow(f, p.Cal, p.P, p.C, p.F, p.MaxMeal, p.Goal, maxOrderCount, label));
                }
            }

            return samples;
        }

        private static FoodMatchInput CreateFeatureRow(
            FoodSnapshot f,
            double targetCal,
            double targetP,
            double targetC,
            double targetF,
            double maxMealCalories,
            string goal,
            int maxOrderCount,
            float label)
        {
            double idealMealCal = maxMealCalories * 0.85;
            float calDiffRatio = (float)(Math.Abs(f.Calories - idealMealCal) / Math.Max(1.0, maxMealCalories));
            float proteinDensity = (float)((f.Protein * 4.0) / Math.Max(1.0, f.Calories));
            float compliance = f.Calories <= maxMealCalories ? 1.0f : 0.0f;
            float goalWeight = ComputeGoalAlignment(f, goal);
            float popularity = (float)f.OrderCount / Math.Max(1, maxOrderCount);

            return new FoodMatchInput
            {
                MaxMealCalories = (float)maxMealCalories,
                TargetProteinPerMeal = (float)(targetP / 3.0),
                TargetCarbsPerMeal = (float)(targetC / 3.0),
                TargetFatPerMeal = (float)(targetF / 3.0),
                FoodCalories = (float)f.Calories,
                FoodProtein = (float)f.Protein,
                FoodCarbs = (float)f.Carbs,
                FoodFat = (float)f.Fat,
                CalorieDiffRatio = calDiffRatio,
                ProteinDensity = proteinDensity,
                CalorieCompliance = compliance,
                GoalWeightScore = goalWeight,
                OrderPopularity = popularity,
                AvgRating = (float)f.AvgRating,
                Label = label
            };
        }

        private static float ComputeGoalAlignment(FoodSnapshot f, string goal)
        {
            string text = $"{f.CategoryName} {f.Name} {f.Description}".ToLowerInvariant();
            if (goal == "giam-mo")
            {
                double score = f.Calories <= 480 ? 0.9 : 0.45;
                if (text.Contains("giảm") || text.Contains("salad") || text.Contains("low")) score += 0.1;
                return (float)Math.Min(1.0, score);
            }
            if (goal == "tang-co")
            {
                double score = f.Protein >= 28 ? 0.9 : (f.Protein >= 20 ? 0.7 : 0.4);
                if (text.Contains("tăng cơ") || text.Contains("protein") || text.Contains("bò") || text.Contains("gà")) score += 0.1;
                return (float)Math.Min(1.0, score);
            }
            if (goal == "eat-clean")
            {
                double score = (text.Contains("eat") || text.Contains("clean") || text.Contains("detox") || text.Contains("quinoa")) ? 0.95 : 0.65;
                return (float)score;
            }
            return 0.75f;
        }

        private static float ComputeTargetLabel(FoodSnapshot f, double maxMealCal, string goal, int maxOrderCount)
        {
            double score = 50.0;
            if (f.Calories <= maxMealCal) score += 22.0;
            else score -= Math.Min(30.0, (f.Calories - maxMealCal) / 15.0);

            double calDiff = Math.Abs(f.Calories - maxMealCal * 0.85) / Math.Max(1.0, maxMealCal);
            score += Math.Max(0, 10.0 - calDiff * 14.0);

            score += ComputeGoalAlignment(f, goal) * 14.0;
            score += ((double)f.OrderCount / Math.Max(1, maxOrderCount)) * 4.0;
            score += Math.Max(0, f.AvgRating - 4.0) * 2.0;

            return (float)Math.Clamp(score, 20.0, 99.0);
        }

        private static string BuildReason(FoodSnapshot f, double maxMealCal, string goal)
        {
            var parts = new List<string> { $"Cụm {f.ClusterName}" };
            if (f.Calories <= maxMealCal)
                parts.Add($"{f.Calories:0} Kcal đạt ngưỡng ≤ {maxMealCal:0} Kcal");
            else
                parts.Add($"{f.Calories:0} Kcal (giàu năng lượng)");

            if (goal == "tang-co" && f.Protein >= 22)
                parts.Add($"giàu đạm ({f.Protein:0}g Protein)");
            else if (goal == "giam-mo" && f.Calories <= 500)
                parts.Add("nhẹ calo hỗ trợ siết mỡ");
            else if (f.OrderCount > 0)
                parts.Add($"đã có {f.OrderCount} lượt đặt");

            return string.Join(" • ", parts);
        }
    }
}
