-- ==============================================================================
-- DỰ ÁN NUTRIBITE / GROWVIET - SCRIPT TẠO DATABASE VÀ DỮ LIỆU ĐẦY ĐỦ
-- Phiên bản: Toàn diện (Cấu trúc bảng + Ràng buộc + Dữ liệu thực tế + Tài khoản)
-- Hướng dẫn: Mở SQL Server Management Studio (SSMS) hoặc Azure Data Studio, 
--           mở file này và nhấn [Execute] (hoặc F5) 1 lần duy nhất.
-- ==============================================================================

IF NOT EXISTS (SELECT * FROM sys.databases WHERE name = N'GrowViet')
BEGIN
    CREATE DATABASE [GrowViet];
END
GO

USE [GrowViet];
GO

-- ==============================================================================
-- 1. BẢNG THEO DÕI MIGRATION EF CORE
-- ==============================================================================
IF OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] NVARCHAR(150) NOT NULL,
        [ProductVersion] NVARCHAR(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

-- ==============================================================================
-- 2. TẠO CẤU TRÚC BẢNG (SCHEMA)
-- ==============================================================================

-- 2.1. FoodCategories (Danh mục món ăn)
IF OBJECT_ID(N'[FoodCategories]', N'U') IS NULL
BEGIN
    CREATE TABLE [FoodCategories] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [Name] NVARCHAR(100) NOT NULL,
        [Description] NVARCHAR(MAX) NOT NULL,
        CONSTRAINT [PK_FoodCategories] PRIMARY KEY ([Id])
    );
END;
GO

-- 2.2. MealPlans (Gói ăn định kỳ)
IF OBJECT_ID(N'[MealPlans]', N'U') IS NULL
BEGIN
    CREATE TABLE [MealPlans] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [Name] NVARCHAR(200) NOT NULL,
        [Description] NVARCHAR(MAX) NOT NULL,
        [Goal] NVARCHAR(MAX) NOT NULL,
        [DurationDays] INT NOT NULL,
        [MealsPerDay] INT NOT NULL,
        [CaloriesPerDay] FLOAT NOT NULL,
        [Price] DECIMAL(18,2) NOT NULL,
        [ImageUrl] NVARCHAR(MAX) NOT NULL,
        [IsActive] BIT NOT NULL,
        CONSTRAINT [PK_MealPlans] PRIMARY KEY ([Id])
    );
END;
GO

-- 2.3. Promotions (Khuyến mãi)
IF OBJECT_ID(N'[Promotions]', N'U') IS NULL
BEGIN
    CREATE TABLE [Promotions] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [Code] NVARCHAR(MAX) NOT NULL,
        [Description] NVARCHAR(MAX) NOT NULL,
        [DiscountPercent] DECIMAL(18,2) NOT NULL,
        [StartDate] DATETIME2 NOT NULL,
        [EndDate] DATETIME2 NOT NULL,
        [IsActive] BIT NOT NULL,
        CONSTRAINT [PK_Promotions] PRIMARY KEY ([Id])
    );
END;
GO

-- 2.4. Restaurants (Chi nhánh nhà hàng)
IF OBJECT_ID(N'[Restaurants]', N'U') IS NULL
BEGIN
    CREATE TABLE [Restaurants] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [Name] NVARCHAR(MAX) NOT NULL,
        [Address] NVARCHAR(MAX) NOT NULL,
        [Phone] NVARCHAR(MAX) NOT NULL,
        CONSTRAINT [PK_Restaurants] PRIMARY KEY ([Id])
    );
END;
GO

-- 2.5. Roles (Vai trò người dùng)
IF OBJECT_ID(N'[Roles]', N'U') IS NULL
BEGIN
    CREATE TABLE [Roles] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [Name] NVARCHAR(50) NOT NULL,
        CONSTRAINT [PK_Roles] PRIMARY KEY ([Id])
    );
END;
GO

-- 2.6. Users (Tài khoản người dùng)
IF OBJECT_ID(N'[Users]', N'U') IS NULL
BEGIN
    CREATE TABLE [Users] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [FullName] NVARCHAR(100) NOT NULL,
        [Email] NVARCHAR(100) NOT NULL,
        [Phone] NVARCHAR(20) NOT NULL,
        [PasswordHash] NVARCHAR(MAX) NOT NULL,
        [DateOfBirth] DATETIME2 NULL,
        [Gender] NVARCHAR(MAX) NOT NULL,
        [Height] FLOAT NULL,
        [Weight] FLOAT NULL,
        [ActivityLevel] NVARCHAR(MAX) NOT NULL,
        [CreatedAt] DATETIME2 NOT NULL,
        [UpdatedAt] DATETIME2 NULL,
        [IsActive] BIT NOT NULL,
        CONSTRAINT [PK_Users] PRIMARY KEY ([Id])
    );
END;
GO

-- 2.7. Foods (Món ăn)
IF OBJECT_ID(N'[Foods]', N'U') IS NULL
BEGIN
    CREATE TABLE [Foods] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [CategoryId] INT NOT NULL,
        [Name] NVARCHAR(200) NOT NULL,
        [Description] NVARCHAR(MAX) NOT NULL,
        [ImageUrl] NVARCHAR(MAX) NOT NULL,
        [Price] DECIMAL(18,2) NOT NULL,
        [Calories] FLOAT NOT NULL,
        [Protein] FLOAT NOT NULL,
        [Carbs] FLOAT NOT NULL,
        [Fat] FLOAT NOT NULL,
        [Ingredients] NVARCHAR(MAX) NOT NULL,
        [Allergens] NVARCHAR(MAX) NOT NULL,
        [IsAvailable] BIT NOT NULL,
        [CreatedAt] DATETIME2 NOT NULL,
        [UpdatedAt] DATETIME2 NULL,
        CONSTRAINT [PK_Foods] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Foods_FoodCategories_CategoryId] FOREIGN KEY ([CategoryId]) REFERENCES [FoodCategories] ([Id]) ON DELETE CASCADE
    );
END;
GO

-- 2.8. Tables (Bàn ăn)
IF OBJECT_ID(N'[Tables]', N'U') IS NULL
BEGIN
    CREATE TABLE [Tables] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [RestaurantId] INT NOT NULL,
        [TableNumber] NVARCHAR(MAX) NOT NULL,
        [Capacity] INT NOT NULL,
        [Status] NVARCHAR(MAX) NOT NULL,
        CONSTRAINT [PK_Tables] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Tables_Restaurants_RestaurantId] FOREIGN KEY ([RestaurantId]) REFERENCES [Restaurants] ([Id]) ON DELETE CASCADE
    );
END;
GO

-- 2.9. Addresses (Địa chỉ giao hàng)
IF OBJECT_ID(N'[Addresses]', N'U') IS NULL
BEGIN
    CREATE TABLE [Addresses] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [UserId] INT NOT NULL,
        [Street] NVARCHAR(MAX) NOT NULL,
        [City] NVARCHAR(MAX) NOT NULL,
        [District] NVARCHAR(MAX) NOT NULL,
        [Ward] NVARCHAR(MAX) NOT NULL,
        [IsDefault] BIT NOT NULL,
        CONSTRAINT [PK_Addresses] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Addresses_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
    );
END;
GO

-- 2.10. Employees (Nhân viên)
IF OBJECT_ID(N'[Employees]', N'U') IS NULL
BEGIN
    CREATE TABLE [Employees] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [UserId] INT NOT NULL,
        [RestaurantId] INT NOT NULL,
        [Position] NVARCHAR(MAX) NOT NULL,
        CONSTRAINT [PK_Employees] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Employees_Restaurants_RestaurantId] FOREIGN KEY ([RestaurantId]) REFERENCES [Restaurants] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_Employees_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
    );
END;
GO

-- 2.11. Notifications (Thông báo)
IF OBJECT_ID(N'[Notifications]', N'U') IS NULL
BEGIN
    CREATE TABLE [Notifications] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [UserId] INT NOT NULL,
        [Title] NVARCHAR(MAX) NOT NULL,
        [Message] NVARCHAR(MAX) NOT NULL,
        [IsRead] BIT NOT NULL,
        [CreatedAt] DATETIME2 NOT NULL,
        CONSTRAINT [PK_Notifications] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Notifications_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
    );
END;
GO

-- 2.12. NutritionGoals (Mục tiêu dinh dưỡng)
IF OBJECT_ID(N'[NutritionGoals]', N'U') IS NULL
BEGIN
    CREATE TABLE [NutritionGoals] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [UserId] INT NOT NULL,
        [GoalType] NVARCHAR(MAX) NOT NULL,
        [TargetWeight] FLOAT NOT NULL,
        [DurationWeeks] INT NOT NULL,
        CONSTRAINT [PK_NutritionGoals] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_NutritionGoals_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
    );
END;
GO

-- 2.13. NutritionProfiles (Hồ sơ thể trạng)
IF OBJECT_ID(N'[NutritionProfiles]', N'U') IS NULL
BEGIN
    CREATE TABLE [NutritionProfiles] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [UserId] INT NOT NULL,
        [Height] FLOAT NOT NULL,
        [Weight] FLOAT NOT NULL,
        [Age] INT NOT NULL,
        [Gender] NVARCHAR(MAX) NOT NULL,
        [ActivityLevel] NVARCHAR(MAX) NOT NULL,
        [BMI] FLOAT NOT NULL,
        [BMR] FLOAT NOT NULL,
        [TDEE] FLOAT NOT NULL,
        [CreatedAt] DATETIME2 NOT NULL,
        CONSTRAINT [PK_NutritionProfiles] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_NutritionProfiles_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
    );
END;
GO

-- 2.14. Orders (Đơn hàng)
IF OBJECT_ID(N'[Orders]', N'U') IS NULL
BEGIN
    CREATE TABLE [Orders] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [UserId] INT NOT NULL,
        [OrderType] NVARCHAR(MAX) NOT NULL,
        [OrderDate] DATETIME2 NOT NULL,
        [DeliveryAddressId] INT NULL,
        [TableReservationId] INT NULL,
        [ScheduledTime] DATETIME2 NULL,
        [TotalAmount] DECIMAL(18,2) NOT NULL,
        [PaymentStatus] NVARCHAR(MAX) NOT NULL,
        [OrderStatus] NVARCHAR(MAX) NOT NULL,
        [Note] NVARCHAR(MAX) NOT NULL,
        [CreatedAt] DATETIME2 NOT NULL,
        [UpdatedAt] DATETIME2 NULL,
        CONSTRAINT [PK_Orders] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Orders_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;
GO

-- 2.15. UserRoles (Bảng liên kết Người dùng - Quyền)
IF OBJECT_ID(N'[UserRoles]', N'U') IS NULL
BEGIN
    CREATE TABLE [UserRoles] (
        [UserId] INT NOT NULL,
        [RoleId] INT NOT NULL,
        CONSTRAINT [PK_UserRoles] PRIMARY KEY ([UserId], [RoleId]),
        CONSTRAINT [FK_UserRoles_Roles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [Roles] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_UserRoles_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
    );
END;
GO

-- 2.16. MealPlanFoods (Bảng liên kết Gói ăn - Món ăn)
IF OBJECT_ID(N'[MealPlanFoods]', N'U') IS NULL
BEGIN
    CREATE TABLE [MealPlanFoods] (
        [MealPlanId] INT NOT NULL,
        [FoodId] INT NOT NULL,
        CONSTRAINT [PK_MealPlanFoods] PRIMARY KEY ([MealPlanId], [FoodId]),
        CONSTRAINT [FK_MealPlanFoods_Foods_FoodId] FOREIGN KEY ([FoodId]) REFERENCES [Foods] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_MealPlanFoods_MealPlans_MealPlanId] FOREIGN KEY ([MealPlanId]) REFERENCES [MealPlans] ([Id]) ON DELETE CASCADE
    );
END;
GO

-- 2.17. TableReservations (Đặt bàn)
IF OBJECT_ID(N'[TableReservations]', N'U') IS NULL
BEGIN
    CREATE TABLE [TableReservations] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [UserId] INT NOT NULL,
        [TableId] INT NOT NULL,
        [ReservationDate] DATETIME2 NOT NULL,
        [ReservationTime] TIME(7) NOT NULL,
        [NumberOfPeople] INT NOT NULL,
        [Status] NVARCHAR(MAX) NOT NULL,
        CONSTRAINT [PK_TableReservations] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_TableReservations_Tables_TableId] FOREIGN KEY ([TableId]) REFERENCES [Tables] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_TableReservations_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
    );
END;
GO

-- 2.18. DeliverySchedules (Lịch giao hàng / Suất ăn)
IF OBJECT_ID(N'[DeliverySchedules]', N'U') IS NULL
BEGIN
    CREATE TABLE [DeliverySchedules] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [OrderId] INT NOT NULL,
        [DeliveryDate] DATETIME2 NOT NULL,
        [DeliveryTime] TIME(7) NOT NULL,
        [Status] NVARCHAR(MAX) NOT NULL,
        [DeliveryStaffId] INT NULL,
        [Note] NVARCHAR(MAX) NOT NULL,
        CONSTRAINT [PK_DeliverySchedules] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_DeliverySchedules_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([Id]) ON DELETE CASCADE
    );
END;
GO

-- 2.19. OrderDetails (Chi tiết đơn hàng)
IF OBJECT_ID(N'[OrderDetails]', N'U') IS NULL
BEGIN
    CREATE TABLE [OrderDetails] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [OrderId] INT NOT NULL,
        [FoodId] INT NOT NULL,
        [Quantity] INT NOT NULL,
        [UnitPrice] DECIMAL(18,2) NOT NULL,
        [SubTotal] DECIMAL(18,2) NOT NULL,
        CONSTRAINT [PK_OrderDetails] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_OrderDetails_Foods_FoodId] FOREIGN KEY ([FoodId]) REFERENCES [Foods] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_OrderDetails_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([Id]) ON DELETE CASCADE
    );
END;
GO

-- 2.20. Payments (Thanh toán)
IF OBJECT_ID(N'[Payments]', N'U') IS NULL
BEGIN
    CREATE TABLE [Payments] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [OrderId] INT NOT NULL,
        [Amount] DECIMAL(18,2) NOT NULL,
        [PaymentMethod] NVARCHAR(MAX) NOT NULL,
        [Status] NVARCHAR(MAX) NOT NULL,
        [CreatedAt] DATETIME2 NOT NULL,
        CONSTRAINT [PK_Payments] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Payments_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([Id]) ON DELETE CASCADE
    );
END;
GO

-- 2.21. Reviews (Đánh giá món ăn)
IF OBJECT_ID(N'[Reviews]', N'U') IS NULL
BEGIN
    CREATE TABLE [Reviews] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [UserId] INT NOT NULL,
        [FoodId] INT NULL,
        [OrderId] INT NULL,
        [Rating] INT NOT NULL,
        [Comment] NVARCHAR(MAX) NOT NULL,
        [CreatedAt] DATETIME2 NOT NULL,
        CONSTRAINT [PK_Reviews] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Reviews_Foods_FoodId] FOREIGN KEY ([FoodId]) REFERENCES [Foods] ([Id]),
        CONSTRAINT [FK_Reviews_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([Id]),
        CONSTRAINT [FK_Reviews_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
    );
END;
GO

-- 2.22. SupportMessages (Tin nhắn hỗ trợ AI / CSKH)
IF OBJECT_ID(N'[SupportMessages]', N'U') IS NULL
BEGIN
    CREATE TABLE [SupportMessages] (
        [Id] INT NOT NULL IDENTITY(1,1),
        [UserId] INT NOT NULL,
        [UserName] NVARCHAR(150) NOT NULL DEFAULT '',
        [UserEmail] NVARCHAR(150) NOT NULL DEFAULT '',
        [SenderRole] NVARCHAR(50) NOT NULL DEFAULT 'Customer',
        [AdminId] INT NULL,
        [Content] NVARCHAR(MAX) NOT NULL,
        [CreatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
        [IsRead] BIT NOT NULL DEFAULT 0,
        CONSTRAINT [PK_SupportMessages] PRIMARY KEY ([Id])
    );
END;
GO

-- ==============================================================================
-- 3. TẠO INDEXES ĐẢM BẢO TỐI ƯU HIỆU NĂNG TRUY VẤN
-- ==============================================================================
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Addresses_UserId' AND object_id = OBJECT_ID('Addresses'))
    CREATE INDEX [IX_Addresses_UserId] ON [Addresses] ([UserId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_DeliverySchedules_OrderId' AND object_id = OBJECT_ID('DeliverySchedules'))
    CREATE INDEX [IX_DeliverySchedules_OrderId] ON [DeliverySchedules] ([OrderId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Employees_RestaurantId' AND object_id = OBJECT_ID('Employees'))
    CREATE INDEX [IX_Employees_RestaurantId] ON [Employees] ([RestaurantId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Employees_UserId' AND object_id = OBJECT_ID('Employees'))
    CREATE INDEX [IX_Employees_UserId] ON [Employees] ([UserId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Foods_CategoryId' AND object_id = OBJECT_ID('Foods'))
    CREATE INDEX [IX_Foods_CategoryId] ON [Foods] ([CategoryId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_MealPlanFoods_FoodId' AND object_id = OBJECT_ID('MealPlanFoods'))
    CREATE INDEX [IX_MealPlanFoods_FoodId] ON [MealPlanFoods] ([FoodId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Notifications_UserId' AND object_id = OBJECT_ID('Notifications'))
    CREATE INDEX [IX_Notifications_UserId] ON [Notifications] ([UserId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_NutritionGoals_UserId' AND object_id = OBJECT_ID('NutritionGoals'))
    CREATE INDEX [IX_NutritionGoals_UserId] ON [NutritionGoals] ([UserId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_NutritionProfiles_UserId' AND object_id = OBJECT_ID('NutritionProfiles'))
    CREATE INDEX [IX_NutritionProfiles_UserId] ON [NutritionProfiles] ([UserId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_OrderDetails_FoodId' AND object_id = OBJECT_ID('OrderDetails'))
    CREATE INDEX [IX_OrderDetails_FoodId] ON [OrderDetails] ([FoodId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_OrderDetails_OrderId' AND object_id = OBJECT_ID('OrderDetails'))
    CREATE INDEX [IX_OrderDetails_OrderId] ON [OrderDetails] ([OrderId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Orders_UserId' AND object_id = OBJECT_ID('Orders'))
    CREATE INDEX [IX_Orders_UserId] ON [Orders] ([UserId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Payments_OrderId' AND object_id = OBJECT_ID('Payments'))
    CREATE INDEX [IX_Payments_OrderId] ON [Payments] ([OrderId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Reviews_FoodId' AND object_id = OBJECT_ID('Reviews'))
    CREATE INDEX [IX_Reviews_FoodId] ON [Reviews] ([FoodId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Reviews_OrderId' AND object_id = OBJECT_ID('Reviews'))
    CREATE INDEX [IX_Reviews_OrderId] ON [Reviews] ([OrderId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Reviews_UserId' AND object_id = OBJECT_ID('Reviews'))
    CREATE INDEX [IX_Reviews_UserId] ON [Reviews] ([UserId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_TableReservations_TableId' AND object_id = OBJECT_ID('TableReservations'))
    CREATE INDEX [IX_TableReservations_TableId] ON [TableReservations] ([TableId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_TableReservations_UserId' AND object_id = OBJECT_ID('TableReservations'))
    CREATE INDEX [IX_TableReservations_UserId] ON [TableReservations] ([UserId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Tables_RestaurantId' AND object_id = OBJECT_ID('Tables'))
    CREATE INDEX [IX_Tables_RestaurantId] ON [Tables] ([RestaurantId]);

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_UserRoles_RoleId' AND object_id = OBJECT_ID('UserRoles'))
    CREATE INDEX [IX_UserRoles_RoleId] ON [UserRoles] ([RoleId]);
GO

-- ==============================================================================
-- 4. ĐỒNG BỘ EF CORE MIGRATION HISTORY
-- ==============================================================================
IF NOT EXISTS (SELECT * FROM [__EFMigrationsHistory] WHERE [MigrationId] = N'20261007112327_InitialCreate')
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261007112327_InitialCreate', N'10.0.12');
END
GO

-- ==============================================================================
-- 5. NẠP DỮ LIỆU ĐẦY ĐỦ (SEED DATA)
-- ==============================================================================

-- 5.1. Roles
IF NOT EXISTS (SELECT * FROM [Roles])
BEGIN
    SET IDENTITY_INSERT [Roles] ON;
    INSERT INTO [Roles] ([Id], [Name]) VALUES
    (1, N'Admin'),
    (2, N'Manager'),
    (3, N'KitchenStaff'),
    (4, N'DeliveryStaff'),
    (5, N'Customer');
    SET IDENTITY_INSERT [Roles] OFF;
END
GO

-- 5.2. Users (Mật khẩu đã băm bằng chuẩn BCrypt tương thích 100% với hệ thống)
-- Admin@123     -> $2a$11$IVSq6Lpa5RwafYGVEZzQsuojLsWfJKZW/a4pHKyIa1CjBAgGpyF9G
-- Bep@123       -> $2a$11$SWmS3BPRCybf48Rlwr2rROC.HHijS..Bwr4uDtqAJilYOr50/3u1e
-- GiaoHang@123  -> $2a$11$4OV93svo9MHetK5vyKUD5um8xTEPABL4.CamCPUF8CiprWD31ktzO
-- Manager@123   -> $2a$11$n.McqfNLFYEp2aPZYadFdej.yuIQojHWOCXLKrEd8zWUyRUH9uQOG
-- KhachHang@123 -> $2a$11$9VHrtBqNguIgIjWZ7dRZU.3crsWkDzP7.0w8cg9asWnlqgiL0ZDIK
IF NOT EXISTS (SELECT * FROM [Users] WHERE [Email] = N'admin@growviet.com')
BEGIN
    SET IDENTITY_INSERT [Users] ON;
    INSERT INTO [Users] ([Id], [FullName], [Email], [Phone], [PasswordHash], [DateOfBirth], [Gender], [Height], [Weight], [ActivityLevel], [CreatedAt], [UpdatedAt], [IsActive]) VALUES
    (1, N'Quản trị viên NutriBite', N'admin@growviet.com', N'0901234566', N'$2a$11$IVSq6Lpa5RwafYGVEZzQsuojLsWfJKZW/a4pHKyIa1CjBAgGpyF9G', '1995-01-01', N'Male', 175, 70, N'Moderate', GETUTCDATE(), GETUTCDATE(), 1),
    (2, N'Quản trị viên GrowViet', N'admin2@growviet.com', N'0901234567', N'$2a$11$IVSq6Lpa5RwafYGVEZzQsuojLsWfJKZW/a4pHKyIa1CjBAgGpyF9G', '1996-05-10', N'Male', 170, 65, N'Light', GETUTCDATE(), GETUTCDATE(), 1),
    (3, N'Bếp Trưởng NutriBite (Trần Minh Quân)', N'bep@growviet.com', N'0901234568', N'$2a$11$SWmS3BPRCybf48Rlwr2rROC.HHijS..Bwr4uDtqAJilYOr50/3u1e', '1992-08-20', N'Male', 165, 60, N'Moderate', GETUTCDATE(), GETUTCDATE(), 1),
    (4, N'Tài xế Nguyễn Văn Hải (43-C1 882.19)', N'giaohang@growviet.com', N'0901234569', N'$2a$11$4OV93svo9MHetK5vyKUD5um8xTEPABL4.CamCPUF8CiprWD31ktzO', '1998-03-15', N'Male', 175, 70, N'Active', GETUTCDATE(), GETUTCDATE(), 1),
    (5, N'Quản lý Điều Hành NutriBite', N'manager@growviet.com', N'0911111121', N'$2a$11$n.McqfNLFYEp2aPZYadFdej.yuIQojHWOCXLKrEd8zWUyRUH9uQOG', '1990-11-12', N'Female', 165, 55, N'Light', GETUTCDATE(), GETUTCDATE(), 1),
    (6, N'Khách hàng mẫu NutriBite', N'khachhang@growviet.com', N'0901234570', N'$2a$11$9VHrtBqNguIgIjWZ7dRZU.3crsWkDzP7.0w8cg9asWnlqgiL0ZDIK', '2000-02-14', N'Female', 160, 52, N'Light', GETUTCDATE(), GETUTCDATE(), 1),
    (7, N'Nguyễn Minh Anh', N'minhanh@gmail.com', N'0911111111', N'$2a$11$9VHrtBqNguIgIjWZ7dRZU.3crsWkDzP7.0w8cg9asWnlqgiL0ZDIK', '1997-04-12', N'Female', 162, 50, N'Sedentary', GETUTCDATE(), GETUTCDATE(), 1),
    (8, N'Trần Hoàng Nam', N'hoangnam@gmail.com', N'0911111112', N'$2a$11$9VHrtBqNguIgIjWZ7dRZU.3crsWkDzP7.0w8cg9asWnlqgiL0ZDIK', '1995-09-08', N'Male', 178, 75, N'Active', GETUTCDATE(), GETUTCDATE(), 1),
    (9, N'Lê Ngọc Mai', N'ngocmai@gmail.com', N'0911111113', N'$2a$11$9VHrtBqNguIgIjWZ7dRZU.3crsWkDzP7.0w8cg9asWnlqgiL0ZDIK', '1999-07-25', N'Female', 158, 48, N'Moderate', GETUTCDATE(), GETUTCDATE(), 1),
    (10, N'Phạm Quốc Huy', N'quochuy@gmail.com', N'0911111114', N'$2a$11$9VHrtBqNguIgIjWZ7dRZU.3crsWkDzP7.0w8cg9asWnlqgiL0ZDIK', '1993-12-30', N'Male', 180, 80, N'Active', GETUTCDATE(), GETUTCDATE(), 1),
    (11, N'Võ Thảo Vy', N'thaovy@gmail.com', N'0911111115', N'$2a$11$9VHrtBqNguIgIjWZ7dRZU.3crsWkDzP7.0w8cg9asWnlqgiL0ZDIK', '2001-01-19', N'Female', 165, 52, N'Light', GETUTCDATE(), GETUTCDATE(), 1),
    (12, N'Nguyễn Gia Bảo', N'giabao@gmail.com', N'0911111116', N'$2a$11$9VHrtBqNguIgIjWZ7dRZU.3crsWkDzP7.0w8cg9asWnlqgiL0ZDIK', '1996-06-17', N'Male', 170, 68, N'Sedentary', GETUTCDATE(), GETUTCDATE(), 1),
    (13, N'Trần Minh Khang', N'minhkhang@gmail.com', N'0911111117', N'$2a$11$9VHrtBqNguIgIjWZ7dRZU.3crsWkDzP7.0w8cg9asWnlqgiL0ZDIK', '1994-03-22', N'Male', 172, 70, N'Light', GETUTCDATE(), GETUTCDATE(), 1),
    (14, N'Lê Khánh Linh', N'khanhlinh@gmail.com', N'0911111118', N'$2a$11$9VHrtBqNguIgIjWZ7dRZU.3crsWkDzP7.0w8cg9asWnlqgiL0ZDIK', '2002-10-05', N'Female', 155, 45, N'Sedentary', GETUTCDATE(), GETUTCDATE(), 1),
    (15, N'Đặng Hoàng Yến', N'hoangyen@gmail.com', N'0911111119', N'$2a$11$9VHrtBqNguIgIjWZ7dRZU.3crsWkDzP7.0w8cg9asWnlqgiL0ZDIK', '1998-08-14', N'Female', 168, 58, N'Moderate', GETUTCDATE(), GETUTCDATE(), 1),
    (16, N'Bùi Văn Tùng', N'vantung@gmail.com', N'0911111120', N'$2a$11$9VHrtBqNguIgIjWZ7dRZU.3crsWkDzP7.0w8cg9asWnlqgiL0ZDIK', '1991-05-18', N'Male', 175, 85, N'Active', GETUTCDATE(), GETUTCDATE(), 1);
    SET IDENTITY_INSERT [Users] OFF;
END
GO

-- 5.3. UserRoles
IF NOT EXISTS (SELECT * FROM [UserRoles])
BEGIN
    INSERT INTO [UserRoles] ([UserId], [RoleId]) VALUES
    (1, 1), -- Admin
    (2, 1), -- Admin2
    (3, 3), -- Bếp Trưởng (KitchenStaff)
    (4, 4), -- Shipper (DeliveryStaff)
    (5, 2), -- Manager
    (6, 5), -- Khách hàng
    (7, 5),
    (8, 5),
    (9, 5),
    (10, 5),
    (11, 5),
    (12, 5),
    (13, 5),
    (14, 5),
    (15, 5),
    (16, 5);
END
GO

-- 5.4. Restaurants
IF NOT EXISTS (SELECT * FROM [Restaurants])
BEGIN
    SET IDENTITY_INSERT [Restaurants] ON;
    INSERT INTO [Restaurants] ([Id], [Name], [Address], [Phone]) VALUES
    (1, N'GrowViet Đà Nẵng - Hải Châu', N'123 Lê Lợi, Hải Châu, Đà Nẵng', N'0236111111'),
    (2, N'GrowViet Đà Nẵng - Sơn Trà', N'456 Ngô Quyền, Sơn Trà, Đà Nẵng', N'0236222222');
    SET IDENTITY_INSERT [Restaurants] OFF;
END
GO

-- 5.5. Tables
IF NOT EXISTS (SELECT * FROM [Tables])
BEGIN
    SET IDENTITY_INSERT [Tables] ON;
    INSERT INTO [Tables] ([Id], [RestaurantId], [TableNumber], [Capacity], [Status]) VALUES
    (1, 1, N'Bàn 01', 4, N'Available'),
    (2, 1, N'Bàn 02', 4, N'Available'),
    (3, 1, N'Bàn 03', 4, N'Available'),
    (4, 1, N'Bàn 04', 4, N'Available'),
    (5, 1, N'Bàn 05', 4, N'Available'),
    (6, 1, N'Bàn 06', 4, N'Available'),
    (7, 1, N'Bàn 07', 4, N'Available'),
    (8, 1, N'Bàn 08', 4, N'Available'),
    (9, 1, N'Bàn 09', 4, N'Available'),
    (10, 1, N'Bàn 10', 4, N'Available'),
    (11, 2, N'Bàn 01', 4, N'Available'),
    (12, 2, N'Bàn 02', 4, N'Available'),
    (13, 2, N'Bàn 03', 4, N'Available'),
    (14, 2, N'Bàn 04', 4, N'Available'),
    (15, 2, N'Bàn 05', 4, N'Available'),
    (16, 2, N'Bàn 06', 4, N'Available'),
    (17, 2, N'Bàn 07', 4, N'Available'),
    (18, 2, N'Bàn 08', 4, N'Available');
    SET IDENTITY_INSERT [Tables] OFF;
END
GO

-- 5.6. Employees
IF NOT EXISTS (SELECT * FROM [Employees])
BEGIN
    SET IDENTITY_INSERT [Employees] ON;
    INSERT INTO [Employees] ([Id], [UserId], [RestaurantId], [Position]) VALUES
    (1, 1, 1, N'Admin'),
    (2, 3, 1, N'KitchenStaff'),
    (3, 4, 1, N'DeliveryStaff'),
    (4, 5, 1, N'Manager');
    SET IDENTITY_INSERT [Employees] OFF;
END
GO

-- 5.7. FoodCategories
IF NOT EXISTS (SELECT * FROM [FoodCategories])
BEGIN
    SET IDENTITY_INSERT [FoodCategories] ON;
    INSERT INTO [FoodCategories] ([Id], [Name], [Description]) VALUES
    (1, N'Tăng cân', N'Danh mục Tăng cân cho chế độ dinh dưỡng giàu năng lượng lành mạnh'),
    (2, N'Giảm cân', N'Danh mục Giảm cân thâm hụt calo chuẩn Eat Clean'),
    (3, N'Tăng cơ', N'Danh mục Tăng cơ giàu Protein cao cấp cho người tập luyện'),
    (4, N'Duy trì cân nặng', N'Danh mục Duy trì vóc dáng và sức khỏe bền vững'),
    (5, N'Ăn cân bằng', N'Danh mục Ăn cân bằng tỷ lệ đạm - xơ - tinh bột tốt'),
    (6, N'Healthy', N'Danh mục món ăn Healthy thanh đạm ít dầu mỡ'),
    (7, N'Eat Clean', N'Danh mục Eat Clean chế biến nguyên bản giữ trọn dưỡng chất'),
    (8, N'Bữa sáng', N'Danh mục Bữa sáng nạp năng lượng nhanh và nhẹ nhàng'),
    (9, N'Bữa trưa', N'Danh mục Bữa trưa văn phòng đủ chất không lo buồn ngủ'),
    (10, N'Bữa tối', N'Danh mục Bữa tối nhẹ nhàng dễ tiêu hóa'),
    (11, N'Đồ ăn nhẹ', N'Danh mục Snack ăn vặt hạt dinh dưỡng và trái cây tươi'),
    (12, N'Đồ uống dinh dưỡng', N'Danh mục Sinh tố, nước ép nguyên chất không thêm đường');
    SET IDENTITY_INSERT [FoodCategories] OFF;
END
GO

-- 5.8. Foods (31 món ăn đầy đủ chỉ số Macro: Calories, Protein, Carbs, Fat)
IF NOT EXISTS (SELECT * FROM [Foods])
BEGIN
    SET IDENTITY_INSERT [Foods] ON;
    INSERT INTO [Foods] ([Id], [CategoryId], [Name], [Description], [ImageUrl], [Price], [Calories], [Protein], [Carbs], [Fat], [Ingredients], [Allergens], [IsAvailable], [CreatedAt], [UpdatedAt]) VALUES
    (1, 3, N'Ức gà áp chảo', N'Ức gà áp chảo tiêu đen mềm mọng, giữ nguyên dưỡng chất.', N'https://images.unsplash.com/photo-1532550907401-a500c9a57435?auto=format&fit=crop&w=500&q=60', 50000.00, 165, 31, 0, 3.6, N'Ức gà tươi phi lê, dầu oliu, tiêu đen, muối hồng', N'Không có', 1, GETUTCDATE(), GETUTCDATE()),
    (2, 3, N'Cơm gạo lứt ức gà', N'Cơm gạo lứt huyết rồng dẻo thơm kết hợp ức gà nướng thảo mộc.', N'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=500&q=60', 65000.00, 350, 35, 45, 5.0, N'Gạo lứt đỏ, ức gà, bông cải xanh, ngô ngọt', N'Không có', 1, GETUTCDATE(), GETUTCDATE()),
    (3, 3, N'Cơm gạo lứt bò áp chảo', N'Thăn bò Úc áp chảo ăn kèm cơm gạo lứt và rau củ quả hấp.', N'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=60', 75000.00, 400, 30, 45, 10.0, N'Thịt thăn bò tươi, gạo lứt, măng tây, cà rốt baby', N'Không có', 1, GETUTCDATE(), GETUTCDATE()),
    (4, 6, N'Cá hồi rau củ', N'Phi lê cá hồi Nauy áp chảo thảo mộc bơ tỏi cùng rau củ sốt mè rang.', N'https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=500&q=60', 90000.00, 380, 25, 20, 22.0, N'Cá hồi Nauy tươi, khoai tây baby, bông cải xanh, sốt chanh leo', N'Hải sản', 1, GETUTCDATE(), GETUTCDATE()),
    (5, 2, N'Salad ức gà', N'Salad tươi mát xà lách Romaine, cà chua bi cùng ức gà xé sốt mè rang.', N'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=500&q=60', 55000.00, 250, 28, 10, 10.0, N'Rau rocket, Romaine, cà chua bi Đà Lạt, ức gà hấp', N'Mè/Vừng', 1, GETUTCDATE(), GETUTCDATE()),
    (6, 2, N'Salad cá ngừ', N'Salad cá ngừ đại dương tươi ngon, sốt giấm táo oliu thanh nhiệt.', N'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=500&q=60', 60000.00, 280, 25, 12, 15.0, N'Cá ngừ ngâm dầu oliu, trứng luộc, xà lách tía, bơ sáp', N'Hải sản', 1, GETUTCDATE(), GETUTCDATE()),
    (7, 2, N'Salad trứng', N'Salad thanh đạm với trứng gà ta lòng đào béo bùi và sốt sữa chua.', N'https://images.unsplash.com/photo-1505253758473-96b3d5ebca49?auto=format&fit=crop&w=500&q=60', 45000.00, 220, 15, 10, 12.0, N'Trứng gà ta thảo mộc, bắp ngọt, xà lách mỡ, sốt chanh mù tạt', N'Trứng', 1, GETUTCDATE(), GETUTCDATE()),
    (8, 8, N'Trứng và bánh mì nguyên cám', N'Bánh mì men chua ngũ cốc nướng giòn kèm 2 quả trứng ốp la bơ tỏi.', N'https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=500&q=60', 40000.00, 300, 18, 35, 10.0, N'Bánh mì đen nguyên cám, 2 trứng ốp la, tiêu đen, xà lách', N'Trứng, Gluten', 1, GETUTCDATE(), GETUTCDATE()),
    (9, 8, N'Yến mạch trái cây', N'Yến mạch cán dẹt ngâm sữa hạnh nhân ăn kèm dâu tây và việt quất tươi.', N'https://images.unsplash.com/photo-1517673132405-a56a62b18caf?auto=format&fit=crop&w=500&q=60', 45000.00, 250, 8, 45, 4.0, N'Yến mạch Quaker Úc, sữa hạt hạnh nhân, dâu tây, kiwi', N'Hạt dinh dưỡng', 1, GETUTCDATE(), GETUTCDATE()),
    (10, 8, N'Yến mạch chuối', N'Cháo yến mạch nấu chậm vị chuối ngọt tự nhiên rắc hạt chia.', N'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=500&q=60', 40000.00, 260, 8, 50, 4.0, N'Yến mạch, chuối già Nam Mỹ, bột quế hữu cơ, mật ong', N'Không có', 1, GETUTCDATE(), GETUTCDATE()),
    (11, 8, N'Granola sữa chua', N'Sữa chua không đường Hy Lạp kèm hạt ngũ cốc sấy giòn Granola NutriBite.', N'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=500&q=60', 50000.00, 320, 12, 40, 12.0, N'Sữa chua Hy Lạp, hạt hạnh nhân, óc chó, yến mạch nướng mật', N'Sữa, Hạt', 1, GETUTCDATE(), GETUTCDATE()),
    (12, 6, N'Sữa chua Hy Lạp trái cây', N'Sữa chua giàu đạm Hy Lạp kết hợp xoài chín và việt quất sấy lạnh.', N'https://images.unsplash.com/photo-1505576399279-565b52d4ac71?auto=format&fit=crop&w=500&q=60', 55000.00, 200, 15, 25, 5.0, N'Sữa chua Hy Lạp, xoài Cát Chu, hạt lựu đỏ', N'Sữa', 1, GETUTCDATE(), GETUTCDATE()),
    (13, 6, N'Cơm gà Healthy', N'Đùi gà rút xương nướng mật ong thảo mộc kèm cơm gạo lứt dẻo ngọt.', N'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&w=500&q=60', 60000.00, 450, 35, 50, 12.0, N'Đùi gà rút xương, gạo lứt, dưa leo Baby, kim chi củ cải', N'Không có', 1, GETUTCDATE(), GETUTCDATE()),
    (14, 6, N'Cơm bò rau củ', N'Bò xào nấm đông cô và đậu Hà Lan đậm vị dinh dưỡng.', N'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=60', 75000.00, 480, 32, 50, 15.0, N'Thịt bò nạc mềm, nấm kim châm, cơm gạo tím than', N'Không có', 1, GETUTCDATE(), GETUTCDATE()),
    (15, 3, N'Bò lúc lắc rau củ', N'Bò Úc cắt khối vuông áp chảo lửa lớn với ớt chuông Đà Lạt 3 màu.', N'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=500&q=60', 80000.00, 420, 28, 20, 25.0, N'Bò thăn mềm, ớt chuông đỏ vàng xanh, hành tây, sốt tiêu xanh', N'Không có', 1, GETUTCDATE(), GETUTCDATE()),
    (16, 3, N'Bò áp chảo khoai lang', N'Bò áp chảo thảo mộc ăn kèm khoai lang mật nướng bùi dẻo.', N'https://images.unsplash.com/photo-1558030006-450675393462?auto=format&fit=crop&w=500&q=60', 85000.00, 450, 30, 40, 18.0, N'Bò bít tết, khoai lang Đà Lạt nướng, măng tây xào bơ', N'Không có', 1, GETUTCDATE(), GETUTCDATE()),
    (17, 3, N'Gà nướng khoai lang', N'Ức gà ướp sốt BBQ Eat Clean nướng thơm phức cùng khoai lang mật.', N'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&w=500&q=60', 70000.00, 380, 35, 40, 8.0, N'Ức gà thảo mộc nướng, khoai lang vàng, salad dầu giấm', N'Không có', 1, GETUTCDATE(), GETUTCDATE()),
    (18, 3, N'Gà sốt tiêu đen', N'Gà phi lê sốt tiêu sọ Phú Quốc cay nồng kích thích vị giác.', N'https://images.unsplash.com/photo-1532550907401-a500c9a57435?auto=format&fit=crop&w=500&q=60', 65000.00, 350, 30, 25, 12.0, N'Thịt gà nạc, sốt tiêu đen nấu chậm, ớt chuông', N'Không có', 1, GETUTCDATE(), GETUTCDATE()),
    (19, 6, N'Gà sốt chanh', N'Ức gà sốt chanh vàng thanh thoát chua ngọt thanh lọc cơ thể.', N'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=500&q=60', 65000.00, 340, 30, 20, 10.0, N'Ức gà, nước cốt chanh vàng Ý, mật ong hoa nhãn', N'Không có', 1, GETUTCDATE(), GETUTCDATE()),
    (20, 2, N'Gà áp chảo rau củ', N'Đĩa ăn thâm hụt calo hoàn hảo cho người đang giảm béo mỡ.', N'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=500&q=60', 60000.00, 300, 32, 15, 12.0, N'Gà phi lê, súp lơ xanh hấp, cà rốt, bắp bao tử', N'Không có', 1, GETUTCDATE(), GETUTCDATE()),
    (21, 6, N'Cá hồi sốt chanh', N'Cá hồi Nauy áp chảo da giòn rưới sốt chanh ngậy thanh tao.', N'https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=500&q=60', 95000.00, 360, 26, 10, 22.0, N'Phi lê cá hồi tươi, sốt bơ chanh vàng, đậu cove Pháp', N'Hải sản', 1, GETUTCDATE(), GETUTCDATE()),
    (22, 3, N'Cá hồi áp chảo', N'Phi lê cá hồi đại dương tươi ngon giàu Omega-3 và Protein tinh khiết.', N'https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=500&q=60', 90000.00, 350, 25, 5, 23.0, N'Cá hồi Nauy, muối biển, thảo mộc Rosemary, chanh lát', N'Hải sản', 1, GETUTCDATE(), GETUTCDATE()),
    (23, 6, N'Cá thu nướng', N'Cá thu tươi nướng muối ớt xanh ăn kèm rau thơm mộc mạc.', N'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=60', 75000.00, 320, 28, 5, 15.0, N'Cá thu biển Đà Nẵng, muối ớt xiêm rừng, rau răm', N'Hải sản', 1, GETUTCDATE(), GETUTCDATE()),
    (24, 2, N'Cá basa áp chảo', N'Cá basa phi lê trắng ngần ít mỡ, mềm tan thơm lừng vị nghệ.', N'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=500&q=60', 55000.00, 280, 20, 5, 18.0, N'Phi lê cá basa sông Hậu, thì là tươi, củ nghệ vàng', N'Hải sản', 1, GETUTCDATE(), GETUTCDATE()),
    (25, 2, N'Cá ngừ áp chảo', N'Cá ngừ đại dương áp chảo mè rang giữ trọn vị ngọt tự nhiên.', N'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=500&q=60', 85000.00, 310, 29, 5, 12.0, N'Cá ngừ Phú Yên, mè đen mè trắng rang, sốt teriyaki ăn kiêng', N'Hải sản, Mè', 1, GETUTCDATE(), GETUTCDATE()),
    (26, 2, N'Tôm rau củ', N'Tôm sú bóc vỏ hấp tươi kết hợp ngô ngọt và đậu Hà Lan luộc giòn.', N'https://images.unsplash.com/photo-1551248429-40975aa4de74?auto=format&fit=crop&w=500&q=60', 70000.00, 220, 25, 15, 5.0, N'Tôm sú tươi sống, ngô ngọt hữu cơ, cà rốt luộc giòn', N'Hải sản', 1, GETUTCDATE(), GETUTCDATE()),
    (27, 3, N'Protein Bowl', N'Bát dinh dưỡng khổng lồ cho gymer: ức gà nướng, trứng luộc, bò áp chảo.', N'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=500&q=60', 85000.00, 550, 45, 50, 15.0, N'Gà áp chảo, thịt bò thăn, trứng gà, hạt quinoa, quả bơ sáp', N'Trứng', 1, GETUTCDATE(), GETUTCDATE()),
    (28, 12, N'Sinh tố chuối yến mạch', N'Sinh tố ngọt thơm bùi béo tự nhiên nạp năng lượng tức thì.', N'https://images.unsplash.com/photo-1553530666-ba11a7da3888?auto=format&fit=crop&w=500&q=60', 35000.00, 200, 5, 45, 2.0, N'Chuối chín, yến mạch cán, sữa tươi không đường, mật ong', N'Sữa', 1, GETUTCDATE(), GETUTCDATE()),
    (29, 12, N'Sinh tố dâu tây việt quất', N'Sinh tố giàu chất chống oxy hóa sáng da thon gọn vóc dáng.', N'https://images.unsplash.com/photo-1553530666-ba11a7da3888?auto=format&fit=crop&w=500&q=60', 40000.00, 180, 4, 40, 2.0, N'Dâu tây Đà Lạt, việt quất tươi, sữa chua không béo', N'Sữa', 1, GETUTCDATE(), GETUTCDATE()),
    (30, 12, N'Sinh tố bơ sáp Đắk Lắk', N'Sinh tố bơ nguyên chất béo ngậy thơm ngon giàu chất béo tốt không bão hòa.', N'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=500&q=60', 45000.00, 300, 4, 20, 22.0, N'Bơ sáp loại 1 Đắk Lắk, sữa hạt hạnh nhân nguyên chất', N'Hạt', 1, GETUTCDATE(), GETUTCDATE()),
    (31, 12, N'Nước ép cần tây táo xanh', N'Nước ép Detox thanh lọc giải nhiệt và làm sạch đường tiêu hóa.', N'https://images.unsplash.com/photo-1613478223719-2ab802602423?auto=format&fit=crop&w=500&q=60', 35000.00, 120, 1, 30, 0.0, N'Cần tây hữu cơ Đà Lạt, táo xanh Granny Smith, chanh vàng', N'Không có', 1, GETUTCDATE(), GETUTCDATE());
    SET IDENTITY_INSERT [Foods] OFF;
END
GO

-- 5.9. MealPlans (Gói ăn định kỳ chuẩn NutriBite)
IF NOT EXISTS (SELECT * FROM [MealPlans])
BEGIN
    SET IDENTITY_INSERT [MealPlans] ON;
    INSERT INTO [MealPlans] ([Id], [Name], [Description], [Goal], [DurationDays], [MealsPerDay], [CaloriesPerDay], [Price], [ImageUrl], [IsActive]) VALUES
    (1, N'Gói Tăng Cân Năng Lượng Chuẩn', N'Thực đơn giàu năng lượng lành mạnh, bổ sung tinh bột phức hợp và protein cao cấp giúp tăng cân an toàn, không tích mỡ thừa.', N'Tăng cân', 7, 3, 2500, 1500000.00, N'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80', 1),
    (2, N'Gói Siêu Tăng Cơ Chuyên Sâu (Muscle Up)', N'Được thiết kế riêng cho người tập gym, thể hình với hàm lượng đạm lên đến 180g/ngày từ ức gà, bò Úc và cá hồi Nauy.', N'Tăng cơ', 30, 4, 2800, 6500000.00, N'https://images.unsplash.com/photo-1532550907401-a500c9a57435?auto=format&fit=crop&w=600&q=80', 1),
    (3, N'Gói Giữ Dáng & Sống Khỏe (Healthy Balance)', N'Cân bằng hoàn hảo các nhóm chất giúp duy trì vóc dáng thon gọn, tăng cường sức đề kháng và tràn đầy sức sống mỗi ngày.', N'Duy trì', 14, 3, 2000, 2800000.00, N'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=600&q=80', 1),
    (4, N'Gói Giảm Mỡ Siết Cân Tốc Hành (Keto & Low Carb)', N'Hạn chế tinh bột xấu, tăng cường chất xơ và chất béo tốt giúp cơ thể chuyển sang trạng thái đốt mỡ tự nhiên mà không thấy mệt mỏi.', N'Giảm cân', 7, 2, 1500, 1200000.00, N'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=600&q=80', 1),
    (5, N'Gói Cân Bằng Dinh Dưỡng Gia Đình', N'Được đo ni đóng giày theo chuẩn tháp dinh dưỡng Viện Dinh Dưỡng Quốc Gia, phù hợp cho mọi thành viên trong gia đình.', N'Duy trì', 7, 3, 2200, 1400000.00, N'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=600&q=80', 1),
    (6, N'Gói Eat Clean Thanh Lọc Cơ Thể (Detox)', N'100% nguyên liệu tự nhiên hữu cơ, không phụ gia công nghiệp, giúp đường ruột thanh lọc và da dẻ rạng ngời.', N'Giảm cân', 14, 3, 1800, 2700000.00, N'https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=600&q=80', 1),
    (7, N'Gói Tăng Cơ Vận Động Viên Chuyên Nghiệp', N'Chế độ ăn khắt khe 5 bữa/ngày dành cho thi đấu và siết cơ cường độ cao với đầy đủ vitamin và khoáng chất vi lượng.', N'Tăng cơ', 30, 5, 3200, 8000000.00, N'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80', 1),
    (8, N'Gói Bữa Trưa Văn Phòng Dinh Dưỡng Nhanh', N'Tiện lợi giao đúng 11:30 sáng mỗi ngày làm việc, sạch sẽ, nóng hổi giúp dân công sở tràn đầy năng lượng làm việc buổi chiều.', N'Duy trì', 5, 1, 650, 350000.00, N'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80', 1);
    SET IDENTITY_INSERT [MealPlans] OFF;
END
GO

-- 5.10. MealPlanFoods
IF NOT EXISTS (SELECT * FROM [MealPlanFoods])
BEGIN
    INSERT INTO [MealPlanFoods] ([MealPlanId], [FoodId]) VALUES
    (1, 1), (1, 2), (1, 3), (1, 8), (1, 28),
    (2, 1), (2, 2), (2, 3), (2, 15), (2, 27),
    (3, 4), (3, 5), (3, 11), (3, 13), (3, 30),
    (4, 5), (4, 6), (4, 7), (4, 20), (4, 31),
    (5, 2), (5, 4), (5, 13), (5, 21), (5, 26),
    (6, 4), (6, 5), (6, 9), (6, 20), (6, 31),
    (7, 1), (7, 2), (7, 3), (7, 16), (7, 27),
    (8, 2), (8, 3), (8, 5), (8, 13), (8, 14);
END
GO

-- 5.11. Addresses
IF NOT EXISTS (SELECT * FROM [Addresses])
BEGIN
    SET IDENTITY_INSERT [Addresses] ON;
    INSERT INTO [Addresses] ([Id], [UserId], [Street], [City], [District], [Ward], [IsDefault]) VALUES
    (1, 6, N'123 Lê Duẩn', N'Đà Nẵng', N'Hải Châu', N'Thạch Thang', 1),
    (2, 7, N'45 Nguyễn Văn Linh', N'Đà Nẵng', N'Hải Châu', N'Nam Dương', 1),
    (3, 8, N'89 Võ Nguyên Giáp', N'Đà Nẵng', N'Sơn Trà', N'Phước Mỹ', 1),
    (4, 9, N'12 Bạch Đằng', N'Đà Nẵng', N'Hải Châu', N'Hải Châu 1', 1),
    (5, 10, N'68 Hùng Vương', N'Đà Nẵng', N'Hải Châu', N'Hải Châu 2', 1),
    (6, 11, N'150 Điện Biên Phủ', N'Đà Nẵng', N'Thanh Khê', N'Chính Gián', 1),
    (7, 12, N'24 Phan Đăng Lưu', N'Đà Nẵng', N'Hải Châu', N'Hòa Cường Bắc', 1),
    (8, 13, N'56 Hoàng Diệu', N'Đà Nẵng', N'Hải Châu', N'Bình Hiên', 1),
    (9, 14, N'77 Trần Cao Vân', N'Đà Nẵng', N'Thanh Khê', N'Tam Thuận', 1),
    (10, 15, N'31 Núi Thành', N'Đà Nẵng', N'Hải Châu', N'Hòa Thuận Đông', 1),
    (11, 16, N'102 Ngô Quyền', N'Đà Nẵng', N'Sơn Trà', N'An Hải Bắc', 1);
    SET IDENTITY_INSERT [Addresses] OFF;
END
GO

-- 5.12. NutritionProfiles
IF NOT EXISTS (SELECT * FROM [NutritionProfiles])
BEGIN
    SET IDENTITY_INSERT [NutritionProfiles] ON;
    INSERT INTO [NutritionProfiles] ([Id], [UserId], [Height], [Weight], [Age], [Gender], [ActivityLevel], [BMI], [BMR], [TDEE], [CreatedAt]) VALUES
    (1, 6, 160, 52, 26, N'Female', N'Light', 20.3, 1300, 1780, GETUTCDATE()),
    (2, 7, 162, 50, 27, N'Female', N'Sedentary', 19.1, 1250, 1500, GETUTCDATE()),
    (3, 8, 178, 75, 29, N'Male', N'Active', 23.7, 1750, 2600, GETUTCDATE()),
    (4, 9, 158, 48, 25, N'Female', N'Moderate', 19.2, 1220, 1850, GETUTCDATE()),
    (5, 10, 180, 80, 31, N'Male', N'Active', 24.7, 1820, 2800, GETUTCDATE()),
    (6, 11, 165, 52, 23, N'Female', N'Light', 19.1, 1320, 1800, GETUTCDATE()),
    (7, 12, 170, 68, 28, N'Male', N'Sedentary', 23.5, 1600, 1920, GETUTCDATE()),
    (8, 13, 172, 70, 30, N'Male', N'Light', 23.7, 1640, 2250, GETUTCDATE()),
    (9, 14, 155, 45, 22, N'Female', N'Sedentary', 18.7, 1180, 1410, GETUTCDATE()),
    (10, 15, 168, 58, 26, N'Female', N'Moderate', 20.5, 1380, 2100, GETUTCDATE()),
    (11, 16, 175, 85, 33, N'Male', N'Active', 27.8, 1850, 2850, GETUTCDATE());
    SET IDENTITY_INSERT [NutritionProfiles] OFF;
END
GO

-- 5.13. NutritionGoals
IF NOT EXISTS (SELECT * FROM [NutritionGoals])
BEGIN
    SET IDENTITY_INSERT [NutritionGoals] ON;
    INSERT INTO [NutritionGoals] ([Id], [UserId], [GoalType], [TargetWeight], [DurationWeeks]) VALUES
    (1, 6, N'Duy trì cân nặng', 52, 8),
    (2, 7, N'Duy trì cân nặng', 50, 4),
    (3, 8, N'Tăng cơ giảm mỡ', 77, 12),
    (4, 9, N'Sống khỏe Eat Clean', 48, 6),
    (5, 10, N'Tăng cơ', 82, 16),
    (6, 11, N'Thon gọn vóc dáng', 50, 8),
    (7, 12, N'Giảm mỡ bụng', 64, 10),
    (8, 13, N'Duy trì cân nặng', 70, 4),
    (9, 14, N'Tăng cân lành mạnh', 48, 8),
    (10, 15, N'Giữ dáng', 56, 6),
    (11, 16, N'Giảm cân tốc hành', 78, 12);
    SET IDENTITY_INSERT [NutritionGoals] OFF;
END
GO

-- 5.14. Promotions
IF NOT EXISTS (SELECT * FROM [Promotions])
BEGIN
    SET IDENTITY_INSERT [Promotions] ON;
    INSERT INTO [Promotions] ([Id], [Code], [Description], [DiscountPercent], [StartDate], [EndDate], [IsActive]) VALUES
    (1, N'NEW10', N'Giảm ngay 10% cho thành viên mới của NutriBite', 10.00, GETUTCDATE(), '2027-12-31T23:59:59', 1),
    (2, N'HEALTHY20', N'Giảm 20% khi đăng ký gói Healthy từ 14 ngày trở lên', 20.00, GETUTCDATE(), '2027-12-31T23:59:59', 1),
    (3, N'WEEKEND', N'Ưu đãi 15% bùng nổ cuối tuần thư thái', 15.00, GETUTCDATE(), '2027-12-31T23:59:59', 1),
    (4, N'MUSCLEUP', N'Ưu đãi 12% toàn bộ Combo Tăng cơ dành cho Gymer', 12.00, GETUTCDATE(), '2027-12-31T23:59:59', 1),
    (5, N'FREESHIP', N'Miễn phí 100% cước phí giao hàng nội thành Đà Nẵng', 100.00, GETUTCDATE(), '2027-12-31T23:59:59', 1),
    (6, N'NUTRI20', N'Giảm ngay 20% toàn bộ đơn hàng NutriBite', 20.00, GETUTCDATE(), '2027-12-31T23:59:59', 1);
    SET IDENTITY_INSERT [Promotions] OFF;
END
GO

-- 5.15. Orders, OrderDetails, Payments, DeliverySchedules
IF NOT EXISTS (SELECT * FROM [Orders])
BEGIN
    SET IDENTITY_INSERT [Orders] ON;
    INSERT INTO [Orders] ([Id], [UserId], [OrderType], [OrderDate], [DeliveryAddressId], [TableReservationId], [ScheduledTime], [TotalAmount], [PaymentStatus], [OrderStatus], [Note], [CreatedAt], [UpdatedAt]) VALUES
    (1, 6, N'Delivery', DATEADD(DAY, -5, GETUTCDATE()), 1, NULL, NULL, 1500000.00, N'Paid', N'Completed', N'Giao ca sáng: 07:00 - 07:30', DATEADD(DAY, -5, GETUTCDATE()), DATEADD(DAY, -5, GETUTCDATE())),
    (2, 7, N'Delivery', DATEADD(DAY, -3, GETUTCDATE()), 2, NULL, NULL, 120000.00, N'Paid', N'Completed', N'Giao tận tay văn phòng tầng 4', DATEADD(DAY, -3, GETUTCDATE()), DATEADD(DAY, -3, GETUTCDATE())),
    (3, 8, N'Delivery', DATEADD(DAY, -2, GETUTCDATE()), 3, NULL, NULL, 165000.00, N'Paid', N'Completed', N'Đồ ăn nhiều rau ít sốt', DATEADD(DAY, -2, GETUTCDATE()), DATEADD(DAY, -2, GETUTCDATE())),
    (4, 9, N'Delivery', DATEADD(DAY, -1, GETUTCDATE()), 4, NULL, NULL, 2800000.00, N'Paid', N'Delivering', N'Gói Healthy 14 ngày - Giao bữa trưa 11:30', DATEADD(DAY, -1, GETUTCDATE()), DATEADD(DAY, -1, GETUTCDATE())),
    (5, 10, N'Delivery', GETUTCDATE(), 5, NULL, NULL, 170000.00, N'Pending', N'Preparing', N'Đang nấu - Khách ăn ít cay', GETUTCDATE(), GETUTCDATE()),
    (6, 11, N'Delivery', GETUTCDATE(), 6, NULL, NULL, 135000.00, N'Pending', N'Pending', N'Đơn mới đặt - Vui lòng chuẩn bị nhanh', GETUTCDATE(), GETUTCDATE()),
    (7, 12, N'DineIn', DATEADD(DAY, -1, GETUTCDATE()), NULL, NULL, NULL, 215000.00, N'Paid', N'Completed', N'Khách dùng bữa tại bàn Bàn 02', DATEADD(DAY, -1, GETUTCDATE()), DATEADD(DAY, -1, GETUTCDATE())),
    (8, 13, N'Delivery', GETUTCDATE(), 8, NULL, NULL, 350000.00, N'Paid', N'Delivering', N'Gói Bữa Trưa Văn Phòng - Giao đúng giờ', GETUTCDATE(), GETUTCDATE());
    SET IDENTITY_INSERT [Orders] OFF;

    SET IDENTITY_INSERT [OrderDetails] ON;
    INSERT INTO [OrderDetails] ([Id], [OrderId], [FoodId], [Quantity], [UnitPrice], [SubTotal]) VALUES
    (1, 1, 2, 1, 65000.00, 65000.00),
    (2, 1, 4, 1, 90000.00, 90000.00),
    (3, 2, 5, 1, 55000.00, 55000.00),
    (4, 2, 28, 1, 35000.00, 35000.00),
    (5, 3, 3, 1, 75000.00, 75000.00),
    (6, 3, 4, 1, 90000.00, 90000.00),
    (7, 4, 4, 1, 90000.00, 90000.00),
    (8, 4, 13, 1, 60000.00, 60000.00),
    (9, 5, 15, 1, 80000.00, 80000.00),
    (10, 5, 22, 1, 90000.00, 90000.00),
    (11, 6, 2, 1, 65000.00, 65000.00),
    (12, 6, 26, 1, 70000.00, 70000.00),
    (13, 7, 3, 1, 75000.00, 75000.00),
    (14, 7, 16, 1, 85000.00, 85000.00),
    (15, 7, 30, 1, 45000.00, 45000.00),
    (16, 8, 2, 1, 65000.00, 65000.00);
    SET IDENTITY_INSERT [OrderDetails] OFF;

    SET IDENTITY_INSERT [Payments] ON;
    INSERT INTO [Payments] ([Id], [OrderId], [Amount], [PaymentMethod], [Status], [CreatedAt]) VALUES
    (1, 1, 1500000.00, N'Card', N'Paid', DATEADD(DAY, -5, GETUTCDATE())),
    (2, 2, 120000.00, N'Momo', N'Paid', DATEADD(DAY, -3, GETUTCDATE())),
    (3, 3, 165000.00, N'Card', N'Paid', DATEADD(DAY, -2, GETUTCDATE())),
    (4, 4, 2800000.00, N'VNPay', N'Paid', DATEADD(DAY, -1, GETUTCDATE())),
    (5, 5, 170000.00, N'COD', N'Pending', GETUTCDATE()),
    (6, 6, 135000.00, N'COD', N'Pending', GETUTCDATE()),
    (7, 7, 215000.00, N'Card', N'Paid', DATEADD(DAY, -1, GETUTCDATE())),
    (8, 8, 350000.00, N'BankTransfer', N'Paid', GETUTCDATE());
    SET IDENTITY_INSERT [Payments] OFF;

    SET IDENTITY_INSERT [DeliverySchedules] ON;
    INSERT INTO [DeliverySchedules] ([Id], [OrderId], [DeliveryDate], [DeliveryTime], [Status], [DeliveryStaffId], [Note]) VALUES
    (1, 1, DATEADD(DAY, -5, GETUTCDATE()), '07:15:00', N'Completed', 4, N'Đã giao thành công lúc 07:18'),
    (2, 2, DATEADD(DAY, -3, GETUTCDATE()), '11:45:00', N'Completed', 4, N'Đã giao thành công lúc 11:40'),
    (3, 3, DATEADD(DAY, -2, GETUTCDATE()), '12:00:00', N'Completed', 4, N'Đã giao cho khách hàng'),
    (4, 4, DATEADD(DAY, -1, GETUTCDATE()), '11:30:00', N'Delivering', 4, N'Shipper đang trên đường đi'),
    (5, 5, GETUTCDATE(), '18:00:00', N'Preparing', 4, N'Chờ bếp nấu xong'),
    (6, 6, GETUTCDATE(), '18:30:00', N'Pending', NULL, N'Đơn mới chưa phân shipper'),
    (7, 8, GETUTCDATE(), '11:30:00', N'Delivering', 4, N'Shipper Nguyễn Văn Hải đang giao');
    SET IDENTITY_INSERT [DeliverySchedules] OFF;
END
GO

-- 5.16. Reviews
IF NOT EXISTS (SELECT * FROM [Reviews])
BEGIN
    SET IDENTITY_INSERT [Reviews] ON;
    INSERT INTO [Reviews] ([Id], [UserId], [FoodId], [OrderId], [Rating], [Comment], [CreatedAt]) VALUES
    (1, 6, 2, 1, 5, N'Cơm gạo lứt mềm thơm, ức gà không bị khô chút nào, ăn rất vừa miệng!', DATEADD(DAY, -4, GETUTCDATE())),
    (2, 7, 5, 2, 5, N'Salad rất tươi giòn, sốt mè rang béo ngậy thơm nức. Sẽ ủng hộ lâu dài!', DATEADD(DAY, -2, GETUTCDATE())),
    (3, 8, 3, 3, 5, N'Thăn bò mềm ngọt tự nhiên, lượng calo và protein chuẩn chỉ cho gymer.', DATEADD(DAY, -1, GETUTCDATE()));
    SET IDENTITY_INSERT [Reviews] OFF;
END
GO

-- 5.17. Notifications
IF NOT EXISTS (SELECT * FROM [Notifications])
BEGIN
    SET IDENTITY_INSERT [Notifications] ON;
    INSERT INTO [Notifications] ([Id], [UserId], [Title], [Message], [IsRead], [CreatedAt]) VALUES
    (1, 6, N'Chào mừng bạn đến với NutriBite', N'Cảm ơn bạn đã lựa chọn NutriBite đồng hành cùng hành trình dinh dưỡng khỏe đẹp!', 1, GETUTCDATE()),
    (2, 6, N'Đơn hàng #DH00001 hoàn tất', N'Đơn hàng của bạn đã được giao thành công. Chúc bạn ngon miệng!', 1, GETUTCDATE()),
    (3, 9, N'Gói ăn của bạn đang được giao', N'Bác tài Nguyễn Văn Hải đang trên đường mang bữa trưa nóng hổi tới cho bạn.', 0, GETUTCDATE());
    SET IDENTITY_INSERT [Notifications] OFF;
END
GO

-- 5.18. SupportMessages (Hỗ trợ khách hàng NutriBot & CSKH)
IF NOT EXISTS (SELECT * FROM [SupportMessages])
BEGIN
    SET IDENTITY_INSERT [SupportMessages] ON;
    INSERT INTO [SupportMessages] ([Id], [UserId], [UserName], [UserEmail], [SenderRole], [AdminId], [Content], [CreatedAt], [IsRead]) VALUES
    (1, 6, N'Khách hàng mẫu NutriBite', N'khachhang@growviet.com', N'Customer', NULL, N'Xin chào NutriBite! Mình muốn tư vấn gói ăn giảm mỡ 14 ngày cho người làm việc văn phòng.', DATEADD(HOUR, -2, GETUTCDATE()), 1),
    (2, 6, N'NutriBot AI Assistant', N'bot@nutribite.vn', N'Admin', 1, N'Dạ chào bạn! Gói ăn Eat Clean 14 ngày hoặc Gói Giảm Mỡ Siết Cân Tốc Hành (1500 Kcal/ngày) là lựa chọn cực kỳ lý tưởng cho người làm việc văn phòng ạ!', DATEADD(HOUR, -2, GETUTCDATE()), 1);
    SET IDENTITY_INSERT [SupportMessages] OFF;
END
GO

PRINT N'==============================================================================';
PRINT N' HOÀN TẤT THIẾT LẬP CƠ SỞ DỮ LIỆU GROUVIET / NUTRIBITE THÀNH CÔNG 100%! ';
PRINT N' Database: GrowViet';
PRINT N' Dữ liệu: Đầy đủ 21 bảng + SupportMessages + Tài khoản (Admin, Bếp, Shipper, Khách)';
PRINT N' Sẵn sàng kết nối và khởi chạy ứng dụng!';
PRINT N'==============================================================================';
GO
