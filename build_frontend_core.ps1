$files = @{
    "css\style.css" = @"
:root {
    --primary-color: #2E7D32; /* Healthy Green */
    --primary-hover: #1B5E20;
    --secondary-color: #81C784;
    --accent-color: #FFB300;
    --bg-color: #FDFBF7; /* Light Cream */
    --text-main: #333333;
    --text-muted: #666666;
    --white: #FFFFFF;
    --shadow: 0 10px 30px rgba(0,0,0,0.05);
    --border-radius: 12px;
}
* {
    margin: 0; padding: 0; box-sizing: border-box;
    font-family: 'Inter', 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
}
body {
    background-color: var(--bg-color);
    color: var(--text-main);
    line-height: 1.6;
}
a { text-decoration: none; color: inherit; }
ul { list-style: none; }

/* Navbar */
header {
    background-color: var(--white);
    padding: 1rem 5%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    box-shadow: 0 2px 10px rgba(0,0,0,0.05);
    position: sticky;
    top: 0; z-index: 100;
}
.logo { font-size: 1.5rem; font-weight: 800; color: var(--primary-color); }
nav ul { display: flex; gap: 2rem; }
nav ul li a { font-weight: 500; transition: color 0.3s; }
nav ul li a:hover { color: var(--primary-color); }
.auth-buttons { display: flex; gap: 1rem; align-items: center; }
.btn {
    padding: 0.5rem 1.5rem; border-radius: 50px; font-weight: 600; cursor: pointer;
    transition: all 0.3s ease; border: none; display: inline-block;
}
.btn-outline { border: 2px solid var(--primary-color); color: var(--primary-color); background: transparent; }
.btn-outline:hover { background: var(--primary-color); color: var(--white); }
.btn-primary { background: var(--primary-color); color: var(--white); }
.btn-primary:hover { background: var(--primary-hover); transform: translateY(-2px); }

/* Hero */
.hero {
    display: flex; align-items: center; justify-content: space-between;
    padding: 5rem 5%; background: linear-gradient(135deg, #e8f5e9 0%, #FDFBF7 100%);
    min-height: 80vh;
}
.hero-content { max-width: 50%; }
.hero-content h1 { font-size: 3.5rem; margin-bottom: 1.5rem; color: #1a1a1a; line-height: 1.2; }
.hero-content p { font-size: 1.2rem; color: var(--text-muted); margin-bottom: 2rem; }
.hero-image { max-width: 45%; }
.hero-image img { width: 100%; border-radius: 20px; box-shadow: var(--shadow); }
.hero-buttons { display: flex; gap: 1rem; }

/* Sections */
.section { padding: 5rem 5%; }
.section-title { text-align: center; font-size: 2.5rem; margin-bottom: 3rem; color: var(--primary-color); }

/* Grid / Cards */
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 2rem; }
.card {
    background: var(--white); border-radius: var(--border-radius);
    padding: 1.5rem; box-shadow: var(--shadow); transition: transform 0.3s;
    display: flex; flex-direction: column;
}
.card:hover { transform: translateY(-5px); }
.card img { width: 100%; height: 200px; object-fit: cover; border-radius: 8px; margin-bottom: 1rem; background: #eee; }
.card h3 { margin-bottom: 0.5rem; }
.card p.desc { color: var(--text-muted); font-size: 0.9rem; flex-grow: 1; }
.card .price { font-size: 1.2rem; font-weight: 700; color: var(--primary-color); margin: 1rem 0; }
.nutrition-tags { display: flex; gap: 0.5rem; margin-bottom: 1rem; font-size: 0.8rem; }
.nutrition-tags span { background: #e8f5e9; color: var(--primary-hover); padding: 0.2rem 0.6rem; border-radius: 20px; }

/* Forms */
.form-container { max-width: 400px; margin: 5rem auto; background: var(--white); padding: 2rem; border-radius: var(--border-radius); box-shadow: var(--shadow); }
.form-container h2 { text-align: center; margin-bottom: 1.5rem; color: var(--primary-color); }
.form-group { margin-bottom: 1.2rem; }
.form-group label { display: block; margin-bottom: 0.5rem; font-weight: 500; }
.form-group input, .form-group select, .form-group textarea {
    width: 100%; padding: 0.8rem; border: 1px solid #ccc; border-radius: 8px; font-family: inherit;
}
.form-group input:focus { outline: none; border-color: var(--primary-color); }
.form-alert { margin-bottom: 1rem; padding: 0.8rem; border-radius: 8px; display: none; }
.form-alert.error { background: #ffebee; color: #c62828; display: block; }
.form-alert.success { background: #e8f5e9; color: #2e7d32; display: block; }

/* Footer */
footer { background: #1a1a1a; color: #fff; padding: 3rem 5%; text-align: center; }
"@;

    "js\app.js" = @"
const API_URL = '/api';

// Utilities
function setToken(token) { localStorage.setItem('gw_token', token); }
function getToken() { return localStorage.getItem('gw_token'); }
function logout() { localStorage.removeItem('gw_token'); window.location.href = 'index.html'; }

function checkAuth() {
    const token = getToken();
    const authDiv = document.getElementById('auth-buttons');
    if (authDiv) {
        if (token) {
            authDiv.innerHTML = `
                <a href=`"profile.html`" class=`"btn btn-outline`">Profile</a>
                <a href=`"orders.html`" class=`"btn btn-outline`">Đơn hàng</a>
                <a href=`"cart.html`" class=`"btn btn-primary`">Giỏ hàng</a>
                <button onclick=`"logout()`" class=`"btn btn-outline`">Đăng xuất</button>
            `;
        } else {
            authDiv.innerHTML = `
                <a href=`"login.html`" class=`"btn btn-outline`">Đăng nhập</a>
                <a href=`"register.html`" class=`"btn btn-primary`">Đăng ký</a>
            `;
        }
    }
}

async function apiFetch(endpoint, method = 'GET', body = null) {
    const headers = { 'Content-Type': 'application/json' };
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    
    const options = { method, headers };
    if (body) options.body = JSON.stringify(body);
    
    const res = await fetch(`${API_URL}${endpoint}`, options);
    if (!res.ok) {
        let msg = 'Lỗi kết nối';
        try { msg = await res.text(); } catch(e){}
        throw new Error(msg);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
}

// Cart System
let cart = JSON.parse(localStorage.getItem('gw_cart')) || [];
function addToCart(foodId, name, price, qty = 1) {
    const existing = cart.find(f => f.foodId === foodId);
    if(existing) existing.quantity += qty;
    else cart.push({foodId, name, price, quantity: qty});
    localStorage.setItem('gw_cart', JSON.stringify(cart));
    alert('Đã thêm vào giỏ hàng!');
}
function clearCart() {
    cart = [];
    localStorage.removeItem('gw_cart');
}

document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
});
"@;

    "index.html" = @"
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>GrowViet - Suất ăn dinh dưỡng cá nhân hóa</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="css/style.css">
</head>
<body>
    <header>
        <div class="logo">GrowViet</div>
        <nav>
            <ul>
                <li><a href="index.html">Trang chủ</a></li>
                <li><a href="menu.html">Thực đơn</a></li>
                <li><a href="meal-plans.html">Gói ăn</a></li>
                <li><a href="nutrition.html">Dinh dưỡng</a></li>
            </ul>
        </nav>
        <div class="auth-buttons" id="auth-buttons"></div>
    </header>

    <section class="hero">
        <div class="hero-content">
            <h1>Ăn đúng nhu cầu.<br>Sống đúng nhịp.</h1>
            <p>GrowViet cung cấp suất ăn dinh dưỡng được cá nhân hóa theo mục tiêu và lịch sinh hoạt của bạn. Đảm bảo sức khỏe, tiết kiệm thời gian.</p>
            <div class="hero-buttons">
                <a href="menu.html" class="btn btn-primary">Khám phá thực đơn</a>
                <a href="nutrition.html" class="btn btn-outline">Thiết lập mục tiêu</a>
            </div>
        </div>
        <div class="hero-image">
            <img src="https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80" alt="Healthy Meal">
        </div>
    </section>

    <section class="section">
        <h2 class="section-title">Quy trình đơn giản</h2>
        <div class="grid" style="text-align:center;">
            <div>
                <h3>1. Chọn mục tiêu</h3>
                <p>Nhập chỉ số cơ thể, chúng tôi sẽ gợi ý mức calories.</p>
            </div>
            <div>
                <h3>2. Chọn món/gói</h3>
                <p>Tự do lựa chọn hàng chục món ăn hấp dẫn mỗi ngày.</p>
            </div>
            <div>
                <h3>3. Đặt lịch</h3>
                <p>Chọn giờ và địa điểm giao hàng tận nơi linh hoạt.</p>
            </div>
            <div>
                <h3>4. Thưởng thức</h3>
                <p>Nhận bữa ăn nóng hổi, tốt cho sức khỏe.</p>
            </div>
        </div>
    </section>

    <footer>
        <p>&copy; 2026 GrowViet. All rights reserved.</p>
    </footer>

    <script src="js/app.js"></script>
</body>
</html>
"@;

    "login.html" = @"
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Đăng nhập - GrowViet</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="css/style.css">
</head>
<body>
    <header>
        <div class="logo"><a href="index.html">GrowViet</a></div>
    </header>
    <div class="form-container">
        <h2>Đăng nhập</h2>
        <div id="login-alert" class="form-alert"></div>
        <form id="login-form">
            <div class="form-group">
                <label>Email</label>
                <input type="email" id="email" required>
            </div>
            <div class="form-group">
                <label>Mật khẩu</label>
                <input type="password" id="password" required>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%">Đăng nhập</button>
        </form>
        <p style="text-align:center; margin-top:1rem;">Chưa có tài khoản? <a href="register.html" style="color:var(--primary-color)">Đăng ký</a></p>
    </div>

    <script src="js/app.js"></script>
    <script>
        document.getElementById('login-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('email').value;
            const password = document.getElementById('password').value;
            const alertBox = document.getElementById('login-alert');
            
            try {
                const res = await apiFetch('/Auth/login', 'POST', { email, password });
                if(res.token) {
                    setToken(res.token);
                    window.location.href = 'index.html';
                }
            } catch (err) {
                alertBox.className = 'form-alert error';
                alertBox.innerText = 'Đăng nhập thất bại: ' + err.message;
            }
        });
    </script>
</body>
</html>
"@;

    "register.html" = @"
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Đăng ký - GrowViet</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="css/style.css">
</head>
<body>
    <header>
        <div class="logo"><a href="index.html">GrowViet</a></div>
    </header>
    <div class="form-container">
        <h2>Đăng ký</h2>
        <div id="reg-alert" class="form-alert"></div>
        <form id="reg-form">
            <div class="form-group">
                <label>Họ và Tên</label>
                <input type="text" id="fullname" required>
            </div>
            <div class="form-group">
                <label>Email</label>
                <input type="email" id="email" required>
            </div>
            <div class="form-group">
                <label>Số điện thoại</label>
                <input type="text" id="phone">
            </div>
            <div class="form-group">
                <label>Mật khẩu</label>
                <input type="password" id="password" required>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%">Đăng ký</button>
        </form>
    </div>

    <script src="js/app.js"></script>
    <script>
        document.getElementById('reg-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const fullname = document.getElementById('fullname').value;
            const email = document.getElementById('email').value;
            const phone = document.getElementById('phone').value;
            const password = document.getElementById('password').value;
            const alertBox = document.getElementById('reg-alert');
            
            try {
                await apiFetch('/Auth/register', 'POST', { fullname, email, phone, password });
                alertBox.className = 'form-alert success';
                alertBox.innerText = 'Đăng ký thành công! Hãy đăng nhập.';
                setTimeout(() => window.location.href='login.html', 1500);
            } catch (err) {
                alertBox.className = 'form-alert error';
                alertBox.innerText = 'Đăng ký thất bại: ' + err.message;
            }
        });
    </script>
</body>
</html>
"@
}

if (!(Test-Path "wwwroot\css")) { New-Item -ItemType Directory -Path "wwwroot\css" | Out-Null }
if (!(Test-Path "wwwroot\js")) { New-Item -ItemType Directory -Path "wwwroot\js" | Out-Null }

foreach ($key in $files.Keys) {
    $path = "wwwroot\$key"
    Set-Content -Path $path -Value $files[$key] -Encoding UTF8
}
