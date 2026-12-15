using GrowViet.Models;
using Microsoft.EntityFrameworkCore;
using System.Linq;
using System;

namespace GrowViet.Data
{
    public static class DbInitializer
    {
        public static void Initialize(GrowVietDbContext context)
        {
            context.Database.Migrate();

            // Dọn dẹp đơn hàng rác (TotalAmount <= 0 hoặc không có OrderDetails, ví dụ #DH00025)
            try
            {
                var invalidOrders = context.Orders
                    .Include(o => o.OrderDetails)
                    .Where(o => o.TotalAmount <= 0 || !o.OrderDetails.Any())
                    .ToList();

                if (invalidOrders.Any())
                {
                    var invalidIds = invalidOrders.Select(o => o.Id).ToList();
                    var invalidSchedules = context.DeliverySchedules.Where(ds => invalidIds.Contains(ds.OrderId)).ToList();
                    if (invalidSchedules.Any()) context.DeliverySchedules.RemoveRange(invalidSchedules);

                    var invalidPayments = context.Payments.Where(p => invalidIds.Contains(p.OrderId)).ToList();
                    if (invalidPayments.Any()) context.Payments.RemoveRange(invalidPayments);

                    context.Orders.RemoveRange(invalidOrders);
                    context.SaveChanges();
                }
            }
            catch { }

            // Tạo bảng SupportMessages nếu chưa có trong database
            try
            {
                context.Database.ExecuteSqlRaw(@"
                    IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='SupportMessages' AND xtype='U')
                    CREATE TABLE SupportMessages (
                        Id INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        UserName NVARCHAR(150) NOT NULL DEFAULT '',
                        UserEmail NVARCHAR(150) NOT NULL DEFAULT '',
                        SenderRole NVARCHAR(50) NOT NULL DEFAULT 'Customer',
                        AdminId INT NULL,
                        Content NVARCHAR(MAX) NOT NULL,
                        CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                        IsRead BIT NOT NULL DEFAULT 0
                    );
                ");
            }
            catch { }

            // 1. Roles
            string[] roleNames = { "Admin", "Manager", "KitchenStaff", "DeliveryStaff", "Customer" };
            foreach(var r in roleNames) {
                if (!context.Roles.Any(x => x.Name == r)) {
                    context.Roles.Add(new Role { Name = r });
                }
            }
            context.SaveChanges();

            // 2. Users
            if (!context.Users.Any(u => u.Email == "khachhang@nutribite.vn" || u.Email == "khachhang@growviet.com"))
            {
                var users = new[]
                {
                    new User { FullName = "Quản trị viên NutriBite", Email = "admin@nutribite.vn", Phone = "0901234567", PasswordHash = BCrypt.Net.BCrypt.HashPassword("Admin@123"), Gender = "Male", Height = 170, Weight = 65, ActivityLevel = "Light" },
                    new User { FullName = "Trần Minh Quân", Email = "bep@nutribite.vn", Phone = "0901234568", PasswordHash = BCrypt.Net.BCrypt.HashPassword("Bep@123"), Gender = "Male", Height = 165, Weight = 60, ActivityLevel = "Moderate" },
                    new User { FullName = "Trần Thanh Tâm", Email = "giaohang@nutribite.vn", Phone = "0901234569", PasswordHash = BCrypt.Net.BCrypt.HashPassword("GiaoHang@123"), Gender = "Male", Height = 175, Weight = 70, ActivityLevel = "Active" },
                    new User { FullName = "Khách hàng mẫu NutriBite", Email = "khachhang@nutribite.vn", Phone = "0901234570", PasswordHash = BCrypt.Net.BCrypt.HashPassword("KhachHang@123"), Gender = "Female", Height = 160, Weight = 55, ActivityLevel = "Light" },
                    new User { FullName = "Nguyễn Minh Anh", Email = "minhanh@gmail.com", Phone = "0911111111", PasswordHash = BCrypt.Net.BCrypt.HashPassword("KhachHang@123"), Gender = "Female", Height = 162, Weight = 50, ActivityLevel = "Sedentary" },
                    new User { FullName = "Trần Hoàng Nam", Email = "hoangnam@gmail.com", Phone = "0911111112", PasswordHash = BCrypt.Net.BCrypt.HashPassword("KhachHang@123"), Gender = "Male", Height = 178, Weight = 75, ActivityLevel = "Active" },
                    new User { FullName = "Lê Ngọc Mai", Email = "ngocmai@gmail.com", Phone = "0911111113", PasswordHash = BCrypt.Net.BCrypt.HashPassword("KhachHang@123"), Gender = "Female", Height = 158, Weight = 48, ActivityLevel = "Moderate" },
                    new User { FullName = "Phạm Quốc Huy", Email = "quochuy@gmail.com", Phone = "0911111114", PasswordHash = BCrypt.Net.BCrypt.HashPassword("KhachHang@123"), Gender = "Male", Height = 180, Weight = 80, ActivityLevel = "Active" },
                    new User { FullName = "Võ Thảo Vy", Email = "thaovy@gmail.com", Phone = "0911111115", PasswordHash = BCrypt.Net.BCrypt.HashPassword("KhachHang@123"), Gender = "Female", Height = 165, Weight = 52, ActivityLevel = "Light" },
                    new User { FullName = "Nguyễn Gia Bảo", Email = "giabao@gmail.com", Phone = "0911111116", PasswordHash = BCrypt.Net.BCrypt.HashPassword("KhachHang@123"), Gender = "Male", Height = 170, Weight = 68, ActivityLevel = "Sedentary" },
                    new User { FullName = "Trần Minh Khang", Email = "minhkhang@gmail.com", Phone = "0911111117", PasswordHash = BCrypt.Net.BCrypt.HashPassword("KhachHang@123"), Gender = "Male", Height = 172, Weight = 70, ActivityLevel = "Light" },
                    new User { FullName = "Lê Khánh Linh", Email = "khanhlinh@gmail.com", Phone = "0911111118", PasswordHash = BCrypt.Net.BCrypt.HashPassword("KhachHang@123"), Gender = "Female", Height = 155, Weight = 45, ActivityLevel = "Sedentary" },
                    new User { FullName = "Đặng Hoàng Yến", Email = "hoangyen@gmail.com", Phone = "0911111119", PasswordHash = BCrypt.Net.BCrypt.HashPassword("KhachHang@123"), Gender = "Female", Height = 168, Weight = 58, ActivityLevel = "Moderate" },
                    new User { FullName = "Bùi Văn Tùng", Email = "vantung@gmail.com", Phone = "0911111120", PasswordHash = BCrypt.Net.BCrypt.HashPassword("KhachHang@123"), Gender = "Male", Height = 175, Weight = 85, ActivityLevel = "Active" },
                    new User { FullName = "Quản lý NutriBite", Email = "manager@nutribite.vn", Phone = "0911111121", PasswordHash = BCrypt.Net.BCrypt.HashPassword("Manager@123"), Gender = "Female", Height = 165, Weight = 55, ActivityLevel = "Light" }
                };
                foreach(var u in users) {
                    if(!context.Users.Any(x => x.Email == u.Email)) context.Users.Add(u);
                }
                context.SaveChanges();

                var rAdmin = context.Roles.First(r => r.Name == "Admin").Id;
                var rKitchen = context.Roles.First(r => r.Name == "KitchenStaff").Id;
                var rDelivery = context.Roles.First(r => r.Name == "DeliveryStaff").Id;
                var rCustomer = context.Roles.First(r => r.Name == "Customer").Id;
                var rManager = context.Roles.First(r => r.Name == "Manager").Id;

                void AssignRole(string email, int roleId) {
                    var u = context.Users.FirstOrDefault(x => x.Email == email);
                    if(u != null && !context.UserRoles.Any(ur => ur.UserId == u.Id && ur.RoleId == roleId)) {
                        context.UserRoles.Add(new UserRole { UserId = u.Id, RoleId = roleId });
                    }
                }

                AssignRole("admin@nutribite.vn", rAdmin);
                AssignRole("bep@nutribite.vn", rKitchen);
                AssignRole("giaohang@nutribite.vn", rDelivery);
                AssignRole("manager@nutribite.vn", rManager);

                string[] custEmails = { "khachhang@nutribite.vn", "minhanh@gmail.com", "hoangnam@gmail.com", "ngocmai@gmail.com", "quochuy@gmail.com", "thaovy@gmail.com", "giabao@gmail.com", "minhkhang@gmail.com", "khanhlinh@gmail.com", "hoangyen@gmail.com", "vantung@gmail.com" };
                foreach(var e in custEmails) AssignRole(e, rCustomer);

                context.SaveChanges();
                context.SaveChanges();
            }

            // Ensure all users have valid BCrypt hashes
            var allUsers = context.Users.ToList();
            bool hashUpdated = false;
            foreach (var u in allUsers)
            {
                if (!u.PasswordHash.StartsWith("$2a$") && !u.PasswordHash.StartsWith("$2b$") && !u.PasswordHash.StartsWith("$2y$"))
                {
                    // Fallback to a default password if we don't know it, but for admin we know it's Admin@123
                    string rawPass = u.Email == "admin@growviet.com" ? "Admin@123" : "KhachHang@123";
                    u.PasswordHash = BCrypt.Net.BCrypt.HashPassword(rawPass);
                    hashUpdated = true;
                }
            }
            if (hashUpdated) context.SaveChanges();

            // 3. Restaurants & Tables
            if (!context.Restaurants.Any())
            {
                var r1 = new Restaurant { Name = "GrowViet Đà Nẵng - Hải Châu", Address = "123 Lê Lợi, Hải Châu, Đà Nẵng", Phone = "0236111111" };
                var r2 = new Restaurant { Name = "GrowViet Đà Nẵng - Sơn Trà", Address = "456 Ngô Quyền, Sơn Trà, Đà Nẵng", Phone = "0236222222" };
                context.Restaurants.AddRange(r1, r2);
                context.SaveChanges();

                for (int i = 1; i <= 6; i++) context.Tables.Add(new Table { RestaurantId = r1.Id, TableNumber = $"Bàn {i:D2}", Capacity = (i <= 2 ? 2 : 4), Status = "Available", Area = "Khu Tầng 1" });
                for (int i = 7; i <= 10; i++) context.Tables.Add(new Table { RestaurantId = r1.Id, TableNumber = $"Bàn {i:D2}", Capacity = 4, Status = "Available", Area = "Khu Sân vườn" });
                for (int i = 11; i <= 12; i++) context.Tables.Add(new Table { RestaurantId = r1.Id, TableNumber = $"Bàn {i:D2}", Capacity = 6, Status = "Available", Area = "Khu VIP" });
                context.SaveChanges();
            }
            else if (!context.Tables.Any())
            {
                var r1 = context.Restaurants.FirstOrDefault();
                if (r1 != null)
                {
                    for (int i = 1; i <= 6; i++) context.Tables.Add(new Table { RestaurantId = r1.Id, TableNumber = $"Bàn {i:D2}", Capacity = (i <= 2 ? 2 : 4), Status = "Available", Area = "Khu Tầng 1" });
                    for (int i = 7; i <= 10; i++) context.Tables.Add(new Table { RestaurantId = r1.Id, TableNumber = $"Bàn {i:D2}", Capacity = 4, Status = "Available", Area = "Khu Sân vườn" });
                    for (int i = 11; i <= 12; i++) context.Tables.Add(new Table { RestaurantId = r1.Id, TableNumber = $"Bàn {i:D2}", Capacity = 6, Status = "Available", Area = "Khu VIP" });
                    context.SaveChanges();
                }
            }

            // 4. Employees
            if (!context.Employees.Any())
            {
                var r1Id = context.Restaurants.First().Id;
                var admin = context.Users.FirstOrDefault(u => u.Email == "admin@nutribite.vn")?.Id ?? 0;
                var bep = context.Users.FirstOrDefault(u => u.Email == "bep@nutribite.vn")?.Id ?? 0;
                var giao = context.Users.FirstOrDefault(u => u.Email == "giaohang@nutribite.vn")?.Id ?? 0;
                var man = context.Users.FirstOrDefault(u => u.Email == "manager@nutribite.vn")?.Id ?? 0;

                if (admin > 0) context.Employees.Add(new Employee { UserId = admin, RestaurantId = r1Id, Position = "Admin" });
                if (bep > 0) context.Employees.Add(new Employee { UserId = bep, RestaurantId = r1Id, Position = "KitchenStaff" });
                if (giao > 0) context.Employees.Add(new Employee { UserId = giao, RestaurantId = r1Id, Position = "DeliveryStaff" });
                if (man > 0) context.Employees.Add(new Employee { UserId = man, RestaurantId = r1Id, Position = "Manager" });
                
                context.SaveChanges();
            }

            // 5. FoodCategories
            if (!context.FoodCategories.Any())
            {
                string[] cats = { "Tăng cân", "Giảm cân", "Tăng cơ", "Duy trì cân nặng", "Ăn cân bằng", "Healthy", "Eat Clean", "Bữa sáng", "Bữa trưa", "Bữa tối", "Đồ ăn nhẹ", "Đồ uống dinh dưỡng" };
                foreach (var c in cats) context.FoodCategories.Add(new FoodCategory { Name = c, Description = $"Danh mục {c} cho chế độ dinh dưỡng" });
                context.SaveChanges();
            }

            // 6. Foods (40+ items)
            if (context.Foods.Count() < 40)
            {
                var cGiamCan = context.FoodCategories.First(c => c.Name == "Giảm cân").Id;
                var cTangCo = context.FoodCategories.First(c => c.Name == "Tăng cơ").Id;
                var cHealthy = context.FoodCategories.First(c => c.Name == "Healthy").Id;
                var cBuaSang = context.FoodCategories.First(c => c.Name == "Bữa sáng").Id;
                var cDoUong = context.FoodCategories.First(c => c.Name == "Đồ uống dinh dưỡng").Id;

                var foods = new[]
                {
                    new Food { CategoryId = cTangCo, Name = "Ức gà áp chảo", Price = 50000, Calories = 165, Protein = 31, Carbs = 0, Fat = 3.6 },
                    new Food { CategoryId = cTangCo, Name = "Cơm gạo lứt ức gà", Price = 65000, Calories = 350, Protein = 35, Carbs = 45, Fat = 5 },
                    new Food { CategoryId = cTangCo, Name = "Cơm gạo lứt bò áp chảo", Price = 75000, Calories = 400, Protein = 30, Carbs = 45, Fat = 10 },
                    new Food { CategoryId = cHealthy, Name = "Cá hồi rau củ", Price = 90000, Calories = 380, Protein = 25, Carbs = 20, Fat = 22 },
                    new Food { CategoryId = cGiamCan, Name = "Salad ức gà", Price = 55000, Calories = 250, Protein = 28, Carbs = 10, Fat = 10 },
                    new Food { CategoryId = cGiamCan, Name = "Salad cá ngừ", Price = 60000, Calories = 280, Protein = 25, Carbs = 12, Fat = 15 },
                    new Food { CategoryId = cGiamCan, Name = "Salad trứng", Price = 45000, Calories = 220, Protein = 15, Carbs = 10, Fat = 12 },
                    new Food { CategoryId = cBuaSang, Name = "Trứng và bánh mì nguyên cám", Price = 40000, Calories = 300, Protein = 18, Carbs = 35, Fat = 10 },
                    new Food { CategoryId = cBuaSang, Name = "Yến mạch trái cây", Price = 45000, Calories = 250, Protein = 8, Carbs = 45, Fat = 4 },
                    new Food { CategoryId = cBuaSang, Name = "Yến mạch chuối", Price = 40000, Calories = 260, Protein = 8, Carbs = 50, Fat = 4 },
                    new Food { CategoryId = cBuaSang, Name = "Granola sữa chua", Price = 50000, Calories = 320, Protein = 12, Carbs = 40, Fat = 12 },
                    new Food { CategoryId = cHealthy, Name = "Sữa chua Hy Lạp trái cây", Price = 55000, Calories = 200, Protein = 15, Carbs = 25, Fat = 5 },
                    new Food { CategoryId = cHealthy, Name = "Cơm gà Healthy", Price = 60000, Calories = 450, Protein = 35, Carbs = 50, Fat = 12 },
                    new Food { CategoryId = cHealthy, Name = "Cơm bò rau củ", Price = 75000, Calories = 480, Protein = 32, Carbs = 50, Fat = 15 },
                    new Food { CategoryId = cTangCo, Name = "Bò lúc lắc rau củ", Price = 80000, Calories = 420, Protein = 28, Carbs = 20, Fat = 25 },
                    new Food { CategoryId = cTangCo, Name = "Bò áp chảo khoai lang", Price = 85000, Calories = 450, Protein = 30, Carbs = 40, Fat = 18 },
                    new Food { CategoryId = cTangCo, Name = "Gà nướng khoai lang", Price = 70000, Calories = 380, Protein = 35, Carbs = 40, Fat = 8 },
                    new Food { CategoryId = cTangCo, Name = "Gà sốt tiêu đen", Price = 65000, Calories = 350, Protein = 30, Carbs = 25, Fat = 12 },
                    new Food { CategoryId = cHealthy, Name = "Gà sốt chanh", Price = 65000, Calories = 340, Protein = 30, Carbs = 20, Fat = 10 },
                    new Food { CategoryId = cGiamCan, Name = "Gà áp chảo rau củ", Price = 60000, Calories = 300, Protein = 32, Carbs = 15, Fat = 12 },
                    new Food { CategoryId = cHealthy, Name = "Cá hồi sốt chanh", Price = 95000, Calories = 360, Protein = 26, Carbs = 10, Fat = 22 },
                    new Food { CategoryId = cTangCo, Name = "Cá hồi áp chảo", Price = 90000, Calories = 350, Protein = 25, Carbs = 5, Fat = 23 },
                    new Food { CategoryId = cHealthy, Name = "Cá thu nướng", Price = 75000, Calories = 320, Protein = 28, Carbs = 5, Fat = 15 },
                    new Food { CategoryId = cGiamCan, Name = "Cá basa áp chảo", Price = 55000, Calories = 280, Protein = 20, Carbs = 5, Fat = 18 },
                    new Food { CategoryId = cGiamCan, Name = "Cá ngừ áp chảo", Price = 85000, Calories = 310, Protein = 29, Carbs = 5, Fat = 12 },
                    new Food { CategoryId = cGiamCan, Name = "Tôm rau củ", Price = 70000, Calories = 220, Protein = 25, Carbs = 15, Fat = 5 },
                    new Food { CategoryId = cTangCo, Name = "Tôm áp chảo", Price = 75000, Calories = 240, Protein = 28, Carbs = 5, Fat = 8 },
                    new Food { CategoryId = cHealthy, Name = "Pasta ức gà", Price = 65000, Calories = 450, Protein = 30, Carbs = 55, Fat = 12 },
                    new Food { CategoryId = cHealthy, Name = "Pasta cá ngừ", Price = 70000, Calories = 460, Protein = 28, Carbs = 55, Fat = 14 },
                    new Food { CategoryId = cTangCo, Name = "Pasta bò", Price = 80000, Calories = 500, Protein = 32, Carbs = 55, Fat = 18 },
                    new Food { CategoryId = cHealthy, Name = "Bún thịt nướng Healthy", Price = 55000, Calories = 400, Protein = 25, Carbs = 50, Fat = 12 },
                    new Food { CategoryId = cHealthy, Name = "Bún gà rau củ", Price = 50000, Calories = 350, Protein = 28, Carbs = 45, Fat = 8 },
                    new Food { CategoryId = cHealthy, Name = "Phở gà Healthy", Price = 55000, Calories = 380, Protein = 30, Carbs = 50, Fat = 10 },
                    new Food { CategoryId = cGiamCan, Name = "Miến gà", Price = 50000, Calories = 320, Protein = 25, Carbs = 40, Fat = 8 },
                    new Food { CategoryId = cHealthy, Name = "Cơm cá thu", Price = 70000, Calories = 450, Protein = 28, Carbs = 50, Fat = 15 },
                    new Food { CategoryId = cHealthy, Name = "Cơm tôm rau củ", Price = 75000, Calories = 420, Protein = 25, Carbs = 50, Fat = 10 },
                    new Food { CategoryId = cBuaSang, Name = "Khoai lang + trứng", Price = 35000, Calories = 250, Protein = 12, Carbs = 35, Fat = 10 },
                    new Food { CategoryId = cBuaSang, Name = "Sandwich gà Healthy", Price = 45000, Calories = 350, Protein = 25, Carbs = 40, Fat = 10 },
                    new Food { CategoryId = cBuaSang, Name = "Sandwich cá ngừ", Price = 50000, Calories = 360, Protein = 22, Carbs = 40, Fat = 12 },
                    new Food { CategoryId = cGiamCan, Name = "Wrap ức gà", Price = 55000, Calories = 320, Protein = 28, Carbs = 30, Fat = 10 },
                    new Food { CategoryId = cTangCo, Name = "Protein Bowl", Price = 85000, Calories = 550, Protein = 45, Carbs = 50, Fat = 15 },
                    new Food { CategoryId = cHealthy, Name = "Healthy Chicken Bowl", Price = 75000, Calories = 450, Protein = 35, Carbs = 45, Fat = 12 },
                    new Food { CategoryId = cTangCo, Name = "Beef Nutrition Bowl", Price = 90000, Calories = 520, Protein = 38, Carbs = 50, Fat = 18 },
                    new Food { CategoryId = cHealthy, Name = "Salmon Nutrition Bowl", Price = 95000, Calories = 480, Protein = 32, Carbs = 40, Fat = 22 },
                    new Food { CategoryId = cBuaSang, Name = "Fruit Yogurt Bowl", Price = 60000, Calories = 250, Protein = 12, Carbs = 40, Fat = 5 },
                    new Food { CategoryId = cBuaSang, Name = "Overnight Oats", Price = 55000, Calories = 300, Protein = 10, Carbs = 50, Fat = 6 },
                    new Food { CategoryId = cDoUong, Name = "Sinh tố chuối", Price = 35000, Calories = 200, Protein = 5, Carbs = 45, Fat = 2 },
                    new Food { CategoryId = cDoUong, Name = "Sinh tố dâu", Price = 40000, Calories = 180, Protein = 4, Carbs = 40, Fat = 2 },
                    new Food { CategoryId = cDoUong, Name = "Sinh tố bơ", Price = 45000, Calories = 300, Protein = 4, Carbs = 20, Fat = 22 },
                    new Food { CategoryId = cDoUong, Name = "Nước ép trái cây", Price = 35000, Calories = 120, Protein = 1, Carbs = 30, Fat = 0 }
                };
                foreach(var f in foods) {
                    if (!context.Foods.Any(x => x.Name == f.Name)) {
                        f.Description = "Món ăn dinh dưỡng cao cấp";
                        f.ImageUrl = "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=500&q=60";
                        f.Ingredients = "Nguyên liệu tươi sạch, rau củ hữu cơ";
                        f.Allergens = "Không có";
                        f.IsAvailable = true;
                        context.Foods.Add(f);
                    }
                }
                context.SaveChanges();
            }

            // 7. MealPlans & MealPlanFoods
            if (!context.MealPlans.Any())
            {
                var plans = new[]
                {
                    new MealPlan { Name = "Gói Tăng Cân Cơ Bản", Goal = "Tăng cân", DurationDays = 7, MealsPerDay = 3, CaloriesPerDay = 2500, Price = 1500000, Description = "Dành cho người gầy", ImageUrl = "" },
                    new MealPlan { Name = "Gói Tăng Cơ", Goal = "Tăng cơ", DurationDays = 30, MealsPerDay = 4, CaloriesPerDay = 2800, Price = 6500000, Description = "Tăng cơ hiệu quả", ImageUrl = "" },
                    new MealPlan { Name = "Gói Healthy", Goal = "Duy trì", DurationDays = 14, MealsPerDay = 3, CaloriesPerDay = 2000, Price = 2800000, Description = "Giữ dáng an toàn", ImageUrl = "" },
                    new MealPlan { Name = "Gói Giảm Cân", Goal = "Giảm cân", DurationDays = 7, MealsPerDay = 2, CaloriesPerDay = 1500, Price = 1200000, Description = "Giảm mỡ nhanh chóng", ImageUrl = "" },
                    new MealPlan { Name = "Gói Cân Bằng Dinh Dưỡng", Goal = "Duy trì", DurationDays = 7, MealsPerDay = 3, CaloriesPerDay = 2200, Price = 1400000, Description = "Dinh dưỡng hài hòa", ImageUrl = "" },
                    new MealPlan { Name = "Gói Eat Clean", Goal = "Giảm cân", DurationDays = 14, MealsPerDay = 3, CaloriesPerDay = 1800, Price = 2700000, Description = "Thanh lọc cơ thể", ImageUrl = "" },
                    new MealPlan { Name = "Gói Tăng Cơ Nâng Cao", Goal = "Tăng cơ", DurationDays = 30, MealsPerDay = 5, CaloriesPerDay = 3200, Price = 8000000, Description = "Cho gymer chuyên nghiệp", ImageUrl = "" },
                    new MealPlan { Name = "Gói Healthy Văn Phòng", Goal = "Duy trì", DurationDays = 5, MealsPerDay = 1, CaloriesPerDay = 600, Price = 350000, Description = "Tiện lợi mang đi làm", ImageUrl = "" }
                };
                context.MealPlans.AddRange(plans);
                context.SaveChanges();

                var allFoods = context.Foods.Take(10).ToList();
                foreach(var p in plans)
                {
                    for(int i=0; i<5; i++) {
                        context.MealPlanFoods.Add(new MealPlanFood { MealPlanId = p.Id, FoodId = allFoods[i].Id });
                    }
                }
                context.SaveChanges();
            }

            var customerRoleId = context.Roles.First(r => r.Name == "Customer").Id;
            var customerUsers = context.Users.Where(u => u.UserRoles.Any(ur => ur.RoleId == customerRoleId)).ToList();

            // 8. Addresses, NutritionProfiles, NutritionGoals
            if (!context.Addresses.Any())
            {
                foreach(var c in customerUsers)
                {
                    context.Addresses.Add(new Address { UserId = c.Id, Street = "123 Đường Số 1", City = "Đà Nẵng", District = "Hải Châu", Ward = "Thạch Thang", IsDefault = true });
                    context.NutritionProfiles.Add(new NutritionProfile { UserId = c.Id, Height = c.Height ?? 170, Weight = c.Weight ?? 65, Age = 25, Gender = c.Gender, ActivityLevel = c.ActivityLevel, BMI = 22, BMR = 1500, TDEE = 2000 });
                    context.NutritionGoals.Add(new NutritionGoal { UserId = c.Id, GoalType = "Duy trì cân nặng", TargetWeight = c.Weight ?? 65, DurationWeeks = 4 });
                }
                context.SaveChanges();
            }

            // 9. Promotions
            var promoEndDate = new DateTime(2027, 12, 31, 23, 59, 59, DateTimeKind.Utc);
            if (!context.Promotions.Any())
            {
                context.Promotions.AddRange(
                    new Promotion { Code = "NUTRI20", Description = "Giảm 20% toàn bộ đơn hàng NutriBite", DiscountPercent = 20, StartDate = DateTime.UtcNow, EndDate = promoEndDate, IsActive = true },
                    new Promotion { Code = "NEW10", Description = "Giảm 10% đơn đầu tiên", DiscountPercent = 10, StartDate = DateTime.UtcNow, EndDate = promoEndDate, IsActive = true },
                    new Promotion { Code = "HEALTHY20", Description = "Giảm 20% gói Healthy", DiscountPercent = 20, StartDate = DateTime.UtcNow, EndDate = promoEndDate, IsActive = true },
                    new Promotion { Code = "WEEKEND", Description = "Ưu đãi cuối tuần", DiscountPercent = 15, StartDate = DateTime.UtcNow, EndDate = promoEndDate, IsActive = true },
                    new Promotion { Code = "MUSCLEUP", Description = "Combo tăng cơ", DiscountPercent = 12, StartDate = DateTime.UtcNow, EndDate = promoEndDate, IsActive = true },
                    new Promotion { Code = "FREESHIP", Description = "Miễn phí vận chuyển", DiscountPercent = 100, StartDate = DateTime.UtcNow, EndDate = promoEndDate, IsActive = true }
                );
                context.SaveChanges();
            }
            else
            {
                bool promoChanged = false;
                var existingPromos = context.Promotions.ToList();
                foreach (var p in existingPromos)
                {
                    if (p.EndDate < promoEndDate)
                    {
                        p.EndDate = promoEndDate;
                        promoChanged = true;
                    }
                }
                if (!existingPromos.Any(p => p.Code.ToUpper() == "NUTRI20"))
                {
                    context.Promotions.Add(new Promotion { Code = "NUTRI20", Description = "Giảm 20% toàn bộ đơn hàng NutriBite", DiscountPercent = 20, StartDate = DateTime.UtcNow, EndDate = promoEndDate, IsActive = true });
                    promoChanged = true;
                }
                if (promoChanged) context.SaveChanges();
            }

            // 10. Orders, OrderDetails, Payments, DeliverySchedules, TableReservations, Reviews, Notifications
            if (context.Orders.Count() < 15)
            {
                var foods = context.Foods.Take(10).ToList();
                var deliveryStaff = context.Users.FirstOrDefault(u => u.Email == "giaohang@nutribite.vn")?.Id ?? context.Users.First().Id;
                
                string[] statuses = { "Pending", "Preparing", "Delivering", "Completed", "Cancelled" };
                var rnd = new Random();

                for (int i = 0; i < 20; i++)
                {
                    var c = customerUsers[i % customerUsers.Count];
                    var address = context.Addresses.FirstOrDefault(a => a.UserId == c.Id);
                    
                    bool isDineIn = i % 3 == 0;
                    var status = statuses[rnd.Next(statuses.Length)];

                    var order = new Order
                    {
                        UserId = c.Id,
                        OrderType = isDineIn ? "DineIn" : "Delivery",
                        OrderDate = DateTime.UtcNow.AddDays(-rnd.Next(0, 10)),
                        DeliveryAddressId = isDineIn ? null : address?.Id,
                        OrderStatus = status,
                        PaymentStatus = (status == "Completed" || status == "Delivering") ? "Paid" : "Pending",
                        Note = "Giao giờ hành chính"
                    };
                    context.Orders.Add(order);
                    context.SaveChanges();

                    decimal total = 0;
                    int numItems = rnd.Next(1, 4);
                    for (int j = 0; j < numItems; j++)
                    {
                        var food = foods[rnd.Next(foods.Count)];
                        int qty = rnd.Next(1, 3);
                        decimal sub = qty * food.Price;
                        total += sub;
                        context.OrderDetails.Add(new OrderDetail { OrderId = order.Id, FoodId = food.Id, Quantity = qty, UnitPrice = food.Price, SubTotal = sub });
                    }
                    order.TotalAmount = total;
                    context.SaveChanges();

                    context.Payments.Add(new Payment { OrderId = order.Id, Amount = total, PaymentMethod = "Card", Status = order.PaymentStatus });

                    if (!isDineIn)
                    {
                        context.DeliverySchedules.Add(new DeliverySchedule { OrderId = order.Id, DeliveryDate = order.OrderDate, DeliveryTime = new TimeSpan(12, 0, 0), Status = status, DeliveryStaffId = deliveryStaff, Note = "Giao cẩn thận" });
                    }
                    else
                    {
                        var table = context.Tables.FirstOrDefault();
                        if (table != null) {
                            context.TableReservations.Add(new TableReservation { UserId = c.Id, TableId = table.Id, ReservationDate = order.OrderDate, ReservationTime = new TimeSpan(19, 0, 0), NumberOfPeople = 2, Status = "Completed" });
                        }
                    }

                    if (status == "Completed")
                    {
                        context.Reviews.Add(new Review { UserId = c.Id, OrderId = order.Id, FoodId = foods[0].Id, Rating = rnd.Next(4, 6), Comment = "Đồ ăn rất ngon và hợp khẩu vị!" });
                    }

                    context.Notifications.Add(new Notification { UserId = c.Id, Title = "Cập nhật đơn hàng", Message = $"Đơn hàng #{order.Id} đang ở trạng thái {order.OrderStatus}", IsRead = i % 2 == 0 });
                }
                context.SaveChanges();
            }
        }
    }
}
