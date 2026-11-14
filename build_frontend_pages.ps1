$files = @{
    "menu.html" = @"
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Thực đơn - GrowViet</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="css/style.css">
    <style>
        .filter-bar { display: flex; gap: 1rem; margin-bottom: 2rem; flex-wrap: wrap; }
        .filter-bar input, .filter-bar select { padding: 0.5rem; border: 1px solid #ddd; border-radius: 8px; }
    </style>
</head>
<body>
    <header>
        <div class="logo"><a href="index.html">GrowViet</a></div>
        <nav>
            <ul>
                <li><a href="index.html">Trang chủ</a></li>
                <li><a href="menu.html" style="color:var(--primary-color)">Thực đơn</a></li>
                <li><a href="meal-plans.html">Gói ăn</a></li>
                <li><a href="nutrition.html">Dinh dưỡng</a></li>
            </ul>
        </nav>
        <div class="auth-buttons" id="auth-buttons"></div>
    </header>

    <section class="section">
        <h2 class="section-title">Thực đơn hôm nay</h2>
        
        <div class="filter-bar">
            <input type="text" id="search" placeholder="Tìm món ăn...">
            <select id="categoryFilter">
                <option value="">Tất cả danh mục</option>
            </select>
        </div>

        <div class="grid" id="foods-grid">
            <p>Đang tải thực đơn...</p>
        </div>
    </section>

    <script src="js/app.js"></script>
    <script>
        let allFoods = [];
        async function loadMenu() {
            try {
                // Load categories for filter
                const cats = await apiFetch('/Categories');
                const catSelect = document.getElementById('categoryFilter');
                if (cats && cats.length > 0) {
                    cats.forEach(c => {
                        catSelect.innerHTML += `<option value="` + c.id + `">` + c.name + `</option>`;
                    });
                }

                allFoods = await apiFetch('/Foods');
                renderFoods(allFoods);
            } catch(e) {
                document.getElementById('foods-grid').innerHTML = '<p style="color:red">Lỗi tải thực đơn.</p>';
            }
        }
        
        function renderFoods(foods) {
            const grid = document.getElementById('foods-grid');
            grid.innerHTML = '';
            if(foods.length === 0) {
                grid.innerHTML = '<p>Không tìm thấy món nào.</p>';
                return;
            }
            foods.forEach(f => {
                const img = f.imageUrl || 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=500&q=60';
                grid.innerHTML += `
                    <div class="card">
                        <img src="` + img + `" alt="` + f.name + `">
                        <h3>` + f.name + `</h3>
                        <div class="nutrition-tags">
                            <span>` + f.calories + ` kcal</span>
                        </div>
                        <p class="desc">` + (f.description || 'Món ăn ngon, bổ dưỡng.') + `</p>
                        <div class="price">` + f.price.toLocaleString() + ` đ</div>
                        <div style="display:flex; gap:10px; margin-top:10px;">
                            <a href="food-detail.html?id=` + f.id + `" class="btn btn-outline" style="flex:1; text-align:center;">Chi tiết</a>
                            <button onclick="addToCart(` + f.id + `, '` + f.name + `', ` + f.price + `)" class="btn btn-primary" style="flex:1">Thêm</button>
                        </div>
                    </div>
                `;
            });
        }

        document.getElementById('search').addEventListener('input', (e) => {
            const val = e.target.value.toLowerCase();
            const cat = document.getElementById('categoryFilter').value;
            filterData(val, cat);
        });

        document.getElementById('categoryFilter').addEventListener('change', (e) => {
            const val = document.getElementById('search').value.toLowerCase();
            const cat = e.target.value;
            filterData(val, cat);
        });

        function filterData(search, catId) {
            let filtered = allFoods;
            if(search) filtered = filtered.filter(f => f.name.toLowerCase().includes(search));
            if(catId) filtered = filtered.filter(f => f.categoryId == catId);
            renderFoods(filtered);
        }

        document.addEventListener('DOMContentLoaded', loadMenu);
    </script>
</body>
</html>
"@;

    "food-detail.html" = @"
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Chi tiết món - GrowViet</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="css/style.css">
    <style>
        .detail-container { display: flex; gap: 3rem; margin-top: 3rem; flex-wrap: wrap; }
        .detail-img { flex: 1; min-width: 300px; }
        .detail-img img { width: 100%; border-radius: 20px; box-shadow: var(--shadow); }
        .detail-info { flex: 1; min-width: 300px; }
        .detail-info h1 { font-size: 2.5rem; color: var(--primary-color); margin-bottom: 1rem; }
        .detail-info .price { font-size: 1.8rem; font-weight: bold; color: var(--text-main); margin-bottom: 1.5rem; }
        .nutrition-box { background: #e8f5e9; padding: 1.5rem; border-radius: 12px; margin-bottom: 2rem; display: flex; gap: 2rem; }
        .nut-item { text-align: center; }
        .nut-item span { display: block; font-weight: bold; font-size: 1.2rem; }
        .nut-item label { color: var(--text-muted); font-size: 0.9rem; }
    </style>
</head>
<body>
    <header>
        <div class="logo"><a href="index.html">GrowViet</a></div>
        <nav>
            <ul>
                <li><a href="index.html">Trang chủ</a></li>
                <li><a href="menu.html" style="color:var(--primary-color)">Thực đơn</a></li>
                <li><a href="meal-plans.html">Gói ăn</a></li>
            </ul>
        </nav>
        <div class="auth-buttons" id="auth-buttons"></div>
    </header>

    <section class="section" id="detail-content">
        <p>Đang tải chi tiết...</p>
    </section>

    <script src="js/app.js"></script>
    <script>
        async function loadDetail() {
            const params = new URLSearchParams(window.location.search);
            const id = params.get('id');
            if(!id) { window.location.href = 'menu.html'; return; }

            try {
                const f = await apiFetch(`/Foods/` + id);
                if(!f) throw new Error();
                const img = f.imageUrl || 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=800&q=80';
                
                document.getElementById('detail-content').innerHTML = `
                    <div class="detail-container">
                        <div class="detail-img">
                            <img src="` + img + `" alt="` + f.name + `">
                        </div>
                        <div class="detail-info">
                            <h1>` + f.name + `</h1>
                            <p style="margin-bottom:1rem; color:var(--text-muted);">` + (f.description || '') + `</p>
                            <div class="price">` + f.price.toLocaleString() + ` đ</div>
                            
                            <div class="nutrition-box">
                                <div class="nut-item"><span>` + f.calories + `</span><label>Calories</label></div>
                                <div class="nut-item"><span>` + f.protein + `g</span><label>Protein</label></div>
                                <div class="nut-item"><span>` + f.carbs + `g</span><label>Carbs</label></div>
                                <div class="nut-item"><span>` + f.fat + `g</span><label>Fat</label></div>
                            </div>
                            
                            <div style="margin-bottom: 2rem;">
                                <strong>Thành phần:</strong> ` + (f.ingredients || 'Đang cập nhật') + `<br><br>
                                <strong>Dị ứng:</strong> ` + (f.allergens || 'Không') + `
                            </div>
                            
                            <div style="display:flex; gap:1rem;">
                                <button onclick="addToCart(` + f.id + `, '` + f.name + `', ` + f.price + `)" class="btn btn-primary" style="padding: 1rem 3rem;">Thêm vào giỏ</button>
                                <a href="cart.html" class="btn btn-outline" style="padding: 1rem 3rem;">Xem giỏ hàng</a>
                            </div>
                        </div>
                    </div>
                `;
            } catch(e) {
                document.getElementById('detail-content').innerHTML = '<p style="color:red">Không tìm thấy món ăn.</p>';
            }
        }
        document.addEventListener('DOMContentLoaded', loadDetail);
    </script>
</body>
</html>
"@;

    "nutrition.html" = @"
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Hồ sơ Dinh dưỡng - GrowViet</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="css/style.css">
    <style>
        .res-box { margin-top: 2rem; padding: 2rem; background: #e8f5e9; border-radius: 12px; display: none; }
        .res-box h3 { color: var(--primary-color); margin-bottom: 1rem; }
    </style>
</head>
<body>
    <header>
        <div class="logo"><a href="index.html">GrowViet</a></div>
        <nav>
            <ul>
                <li><a href="index.html">Trang chủ</a></li>
                <li><a href="menu.html">Thực đơn</a></li>
                <li><a href="nutrition.html" style="color:var(--primary-color)">Dinh dưỡng</a></li>
            </ul>
        </nav>
        <div class="auth-buttons" id="auth-buttons"></div>
    </header>

    <div class="form-container" style="max-width:600px;">
        <h2>Hồ sơ Dinh dưỡng cá nhân</h2>
        <p style="text-align:center; color:var(--text-muted); margin-bottom:2rem;">Tính toán nhu cầu năng lượng và nhận gợi ý món ăn phù hợp.</p>
        <form id="nutri-form">
            <div style="display:flex; gap:1rem;">
                <div class="form-group" style="flex:1;">
                    <label>Giới tính</label>
                    <select id="gender"><option value="Male">Nam</option><option value="Female">Nữ</option></select>
                </div>
                <div class="form-group" style="flex:1;">
                    <label>Tuổi</label>
                    <input type="number" id="age" required value="25">
                </div>
            </div>
            <div style="display:flex; gap:1rem;">
                <div class="form-group" style="flex:1;">
                    <label>Chiều cao (cm)</label>
                    <input type="number" id="height" required value="170">
                </div>
                <div class="form-group" style="flex:1;">
                    <label>Cân nặng (kg)</label>
                    <input type="number" id="weight" required value="65">
                </div>
            </div>
            <div class="form-group">
                <label>Mức độ vận động</label>
                <select id="activity">
                    <option value="1.2">Ít vận động (Việc văn phòng)</option>
                    <option value="1.375">Vận động nhẹ (Thể dục 1-3 lần/tuần)</option>
                    <option value="1.55">Vận động vừa (Thể dục 3-5 lần/tuần)</option>
                    <option value="1.725">Vận động nhiều (Thể dục 6-7 lần/tuần)</option>
                </select>
            </div>
            <div class="form-group">
                <label>Mục tiêu</label>
                <select id="goal">
                    <option value="maintain">Duy trì cân nặng</option>
                    <option value="lose">Giảm cân</option>
                    <option value="gain">Tăng cân / Tăng cơ</option>
                </select>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%">Tính toán & Gợi ý</button>
        </form>

        <div id="result-box" class="res-box">
            <h3>Kết quả ước tính</h3>
            <p><strong>BMI:</strong> <span id="r-bmi"></span></p>
            <p><strong>BMR:</strong> <span id="r-bmr"></span> kcal</p>
            <p><strong>TDEE (Năng lượng tiêu hao):</strong> <span id="r-tdee"></span> kcal/ngày</p>
            <div style="margin-top:1rem; padding-top:1rem; border-top:1px solid #ccc;">
                <p><strong>Mục tiêu:</strong> Nạp khoảng <span id="r-target" style="color:var(--primary-color); font-weight:bold; font-size:1.2rem;"></span> kcal mỗi ngày.</p>
            </div>
            <a href="menu.html" class="btn btn-primary" style="margin-top:1.5rem; display:block; text-align:center;">Xem Thực Đơn Phù Hợp</a>
        </div>
    </div>

    <script src="js/app.js"></script>
    <script>
        document.getElementById('nutri-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const g = document.getElementById('gender').value;
            const a = parseInt(document.getElementById('age').value);
            const h = parseFloat(document.getElementById('height').value);
            const w = parseFloat(document.getElementById('weight').value);
            const act = parseFloat(document.getElementById('activity').value);
            const goal = document.getElementById('goal').value;

            // Tính BMR (Mifflin-St Jeor)
            let bmr = (10 * w) + (6.25 * h) - (5 * a);
            bmr += (g === 'Male') ? +5 : -161;
            
            const tdee = bmr * act;
            const bmi = w / ((h/100)*(h/100));
            
            let target = tdee;
            if(goal === 'lose') target -= 500;
            if(goal === 'gain') target += 500;

            document.getElementById('r-bmi').innerText = bmi.toFixed(1);
            document.getElementById('r-bmr').innerText = Math.round(bmr);
            document.getElementById('r-tdee').innerText = Math.round(tdee);
            document.getElementById('r-target').innerText = Math.round(target);
            
            document.getElementById('result-box').style.display = 'block';
        });
    </script>
</body>
</html>
"@;

    "meal-plans.html" = @"
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Gói ăn - GrowViet</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="css/style.css">
</head>
<body>
    <header>
        <div class="logo"><a href="index.html">GrowViet</a></div>
        <nav>
            <ul>
                <li><a href="index.html">Trang chủ</a></li>
                <li><a href="menu.html">Thực đơn</a></li>
                <li><a href="meal-plans.html" style="color:var(--primary-color)">Gói ăn</a></li>
                <li><a href="nutrition.html">Dinh dưỡng</a></li>
            </ul>
        </nav>
        <div class="auth-buttons" id="auth-buttons"></div>
    </header>

    <section class="section">
        <h2 class="section-title">Gói Ăn Trọn Gói</h2>
        <div class="grid" id="plans-grid">
            <p>Đang tải các gói ăn...</p>
        </div>
    </section>

    <script src="js/app.js"></script>
    <script>
        async function loadPlans() {
            try {
                const plans = await apiFetch('/MealPlans');
                const grid = document.getElementById('plans-grid');
                grid.innerHTML = '';
                if(plans.length === 0) { grid.innerHTML = '<p>Hiện chưa có gói ăn nào.</p>'; return; }
                
                plans.forEach(p => {
                    const img = p.imageUrl || 'https://images.unsplash.com/photo-1498837167922-41c46b66c07f?auto=format&fit=crop&w=500&q=60';
                    grid.innerHTML += `
                        <div class="card">
                            <img src="` + img + `" alt="` + p.name + `">
                            <h3>` + p.name + ` (` + p.durationDays + ` ngày)</h3>
                            <p class="desc">` + (p.description || '') + `</p>
                            <p style="margin-top:10px; font-size:0.9rem; color:var(--primary-color)"><strong>Mục tiêu:</strong> ` + p.goal + `</p>
                            <p style="font-size:0.9rem;"><strong>Calories/ngày:</strong> ` + p.caloriesPerDay + `</p>
                            <p style="font-size:0.9rem;"><strong>Số bữa/ngày:</strong> ` + p.mealsPerDay + `</p>
                            <div class="price">` + p.price.toLocaleString() + ` đ</div>
                            <button onclick="alert('Tính năng mua gói đang được hoàn thiện!')" class="btn btn-primary" style="width:100%">Chọn gói này</button>
                        </div>
                    `;
                });
            } catch(e) {
                document.getElementById('plans-grid').innerHTML = '<p style="color:red">Lỗi tải gói ăn.</p>';
            }
        }
        document.addEventListener('DOMContentLoaded', loadPlans);
    </script>
</body>
</html>
"@;

    "cart.html" = @"
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Giỏ hàng - GrowViet</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="css/style.css">
    <style>
        .cart-table { width: 100%; border-collapse: collapse; margin-top: 2rem; }
        .cart-table th, .cart-table td { padding: 1rem; border-bottom: 1px solid #ddd; text-align: left; }
        .cart-table th { background: #f9f9f9; }
        .cart-total { text-align: right; margin-top: 2rem; font-size: 1.5rem; font-weight: bold; color: var(--primary-color); }
    </style>
</head>
<body>
    <header>
        <div class="logo"><a href="index.html">GrowViet</a></div>
        <nav>
            <ul>
                <li><a href="index.html">Trang chủ</a></li>
                <li><a href="menu.html">Thực đơn</a></li>
            </ul>
        </nav>
        <div class="auth-buttons" id="auth-buttons"></div>
    </header>

    <section class="section">
        <h2 class="section-title">Giỏ hàng của bạn</h2>
        <div id="cart-content" style="max-width: 800px; margin: 0 auto; background: var(--white); padding: 2rem; border-radius: var(--border-radius); box-shadow: var(--shadow);">
            <table class="cart-table">
                <thead><tr><th>Món</th><th>Giá</th><th>SL</th><th>Tổng</th><th></th></tr></thead>
                <tbody id="cart-tbody"></tbody>
            </table>
            <div class="cart-total" id="cart-total">Tổng: 0 đ</div>
            <div style="display:flex; justify-content:space-between; margin-top:2rem;">
                <button onclick="clearCartUI()" class="btn btn-outline">Xóa giỏ hàng</button>
                <a href="checkout.html" class="btn btn-primary">Thanh toán ngay</a>
            </div>
        </div>
    </section>

    <script src="js/app.js"></script>
    <script>
        function renderCart() {
            const tbody = document.getElementById('cart-tbody');
            tbody.innerHTML = '';
            let total = 0;
            if(cart.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Giỏ hàng trống</td></tr>';
                document.getElementById('cart-total').innerText = 'Tổng: 0 đ';
                return;
            }
            cart.forEach((item, index) => {
                const sub = item.price * item.quantity;
                total += sub;
                tbody.innerHTML += `
                    <tr>
                        <td>` + item.name + `</td>
                        <td>` + item.price.toLocaleString() + ` đ</td>
                        <td>` + item.quantity + `</td>
                        <td>` + sub.toLocaleString() + ` đ</td>
                        <td><button onclick="removeIdx(` + index + `)" style="color:red; border:none; background:none; cursor:pointer;">Xóa</button></td>
                    </tr>
                `;
            });
            document.getElementById('cart-total').innerText = 'Tổng: ' + total.toLocaleString() + ' đ';
        }

        function removeIdx(idx) {
            cart.splice(idx, 1);
            localStorage.setItem('gw_cart', JSON.stringify(cart));
            renderCart();
        }

        function clearCartUI() {
            clearCart();
            renderCart();
        }

        document.addEventListener('DOMContentLoaded', renderCart);
    </script>
</body>
</html>
"@;

    "checkout.html" = @"
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Thanh toán - GrowViet</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="css/style.css">
</head>
<body>
    <header>
        <div class="logo"><a href="index.html">GrowViet</a></div>
    </header>

    <div class="form-container" style="max-width:600px;">
        <h2>Xác nhận đơn hàng</h2>
        <div id="chk-alert" class="form-alert"></div>
        <form id="checkout-form">
            <div class="form-group">
                <label>Loại đơn</label>
                <select id="orderType">
                    <option value="Delivery">Giao hàng tận nơi (Delivery)</option>
                    <option value="DineIn">Ăn tại cửa hàng (Dine In)</option>
                </select>
            </div>
            <div class="form-group">
                <label>Ghi chú đơn hàng</label>
                <textarea id="note" rows="3" placeholder="Giao giờ hành chính, không hành ngò..."></textarea>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%; font-size:1.1rem; padding:1rem;">Xác nhận Đặt Hàng</button>
        </form>
    </div>

    <script src="js/app.js"></script>
    <script>
        document.getElementById('checkout-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const alertBox = document.getElementById('chk-alert');
            
            if(!getToken()) {
                alert('Vui lòng đăng nhập trước khi thanh toán!');
                window.location.href = 'login.html';
                return;
            }
            if(cart.length === 0) {
                alert('Giỏ hàng trống!');
                return;
            }

            const payload = {
                orderType: document.getElementById('orderType').value,
                note: document.getElementById('note').value,
                details: cart.map(c => ({ foodId: c.foodId, quantity: c.quantity }))
            };

            try {
                const res = await apiFetch('/Orders', 'POST', payload);
                clearCart();
                alertBox.className = 'form-alert success';
                alertBox.innerHTML = 'Đặt hàng thành công! Mã đơn: <strong>' + res.orderId + '</strong><br>Đang chuyển về trang theo dõi...';
                setTimeout(() => window.location.href='orders.html', 2000);
            } catch (err) {
                alertBox.className = 'form-alert error';
                alertBox.innerText = 'Lỗi đặt hàng: ' + err.message;
            }
        });
    </script>
</body>
</html>
"@;

    "orders.html" = @"
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Đơn hàng của tôi - GrowViet</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="css/style.css">
    <style>
        .order-card { background: var(--white); padding: 1.5rem; border-radius: 8px; box-shadow: var(--shadow); margin-bottom: 1rem; }
        .order-card h3 { color: var(--primary-color); margin-bottom: 0.5rem; }
        .order-meta { font-size: 0.9rem; color: var(--text-muted); margin-bottom: 1rem; }
        .status-badge { display: inline-block; padding: 0.2rem 0.8rem; border-radius: 20px; font-size: 0.8rem; font-weight: bold; background: #e8f5e9; color: var(--primary-hover); }
    </style>
</head>
<body>
    <header>
        <div class="logo"><a href="index.html">GrowViet</a></div>
        <nav>
            <ul>
                <li><a href="index.html">Trang chủ</a></li>
                <li><a href="menu.html">Thực đơn</a></li>
            </ul>
        </nav>
        <div class="auth-buttons" id="auth-buttons"></div>
    </header>

    <section class="section">
        <h2 class="section-title">Lịch sử đơn hàng</h2>
        <div id="orders-list" style="max-width: 800px; margin: 0 auto;">
            <p>Đang tải đơn hàng...</p>
        </div>
    </section>

    <script src="js/app.js"></script>
    <script>
        async function loadOrders() {
            if(!getToken()) { window.location.href='login.html'; return; }
            
            try {
                const orders = await apiFetch('/Orders');
                const list = document.getElementById('orders-list');
                list.innerHTML = '';
                
                if(orders.length === 0) { list.innerHTML = '<p>Bạn chưa có đơn hàng nào.</p>'; return; }
                
                orders.reverse().forEach(o => {
                    list.innerHTML += `
                        <div class="order-card">
                            <h3>Mã đơn: #` + o.id + `</h3>
                            <div class="order-meta">
                                <span>Ngày đặt: ` + new Date(o.orderDate).toLocaleString() + `</span> | 
                                <span>Loại: ` + o.orderType + `</span>
                            </div>
                            <p><strong>Tổng tiền: </strong> ` + o.totalAmount.toLocaleString() + ` đ</p>
                            <div style="margin-top:1rem;">
                                Trạng thái: <span class="status-badge">` + o.orderStatus + `</span>
                                Thanh toán: <span class="status-badge">` + o.paymentStatus + `</span>
                            </div>
                        </div>
                    `;
                });
            } catch(e) {
                document.getElementById('orders-list').innerHTML = '<p style="color:red">Lỗi tải danh sách đơn hàng.</p>';
            }
        }
        document.addEventListener('DOMContentLoaded', loadOrders);
    </script>
</body>
</html>
"@;

    "profile.html" = @"
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Hồ sơ cá nhân - GrowViet</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="css/style.css">
</head>
<body>
    <header>
        <div class="logo"><a href="index.html">GrowViet</a></div>
        <div class="auth-buttons" id="auth-buttons"></div>
    </header>

    <div class="form-container">
        <h2>Hồ sơ của tôi</h2>
        <p style="text-align:center;">Xin chào! Hiện tại tính năng cập nhật hồ sơ đang được hoàn thiện. Vui lòng quay lại sau.</p>
        <div style="text-align:center; margin-top:2rem;">
            <a href="orders.html" class="btn btn-primary">Xem đơn hàng</a>
        </div>
    </div>

    <script src="js/app.js"></script>
</body>
</html>
"@
}

foreach ($key in $files.Keys) {
    $path = "wwwroot\$key"
    Set-Content -Path $path -Value $files[$key] -Encoding UTF8
}
