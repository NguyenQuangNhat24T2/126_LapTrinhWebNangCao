const API_URL = '/api';

// Utilities
function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
function setToken(token) { 
    localStorage.setItem('gw_token', token); 
    localStorage.setItem('token', token); 
}
function getToken() { 
    return localStorage.getItem('gw_token') || localStorage.getItem('token') || null; 
}
function logout(e) {
    if (e && e.preventDefault) e.preventDefault();
    localStorage.removeItem('nutribite_token');
    localStorage.removeItem('nutribite_user');
    localStorage.removeItem('admin_session');
    localStorage.removeItem('gw_token');
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('nutribite_user_name');
    localStorage.removeItem('nutribite_user_email');
    sessionStorage.clear();

    document.cookie = 'token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
    document.cookie = 'gw_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';

    window.location.replace('/login.html');
}
window.logout = logout;

// Global User Dropdown Handlers
function toggleUserDropdown(event) {
    if (event) event.stopPropagation();
    const wrap = document.getElementById('nb-user-dropdown-wrap');
    if (wrap) {
        wrap.classList.toggle('open');
    }
}

// Close dropdown on outside click
document.addEventListener('click', (e) => {
    const wrap = document.getElementById('nb-user-dropdown-wrap');
    if (wrap && wrap.classList.contains('open')) {
        if (!wrap.contains(e.target)) {
            wrap.classList.remove('open');
        }
    }
});

// Close dropdown on Escape key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const wrap = document.getElementById('nb-user-dropdown-wrap');
        if (wrap) wrap.classList.remove('open');
    }
});

// Modern Toast Notification
function showToast(message, type = 'success') {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.style.cssText = 'position:fixed; bottom:20px; right:20px; z-index:9999; display:flex; flex-direction:column; gap:10px; pointer-events:none;';
        document.body.appendChild(container);
    }
    
    // Ngăn chặn toast xếp chồng lên nhau khi bấm liên tục
    while (container.children.length >= 2) {
        container.removeChild(container.firstChild);
    }
    
    const toast = document.createElement('div');
    const bg = type === 'success' ? '#2ecc71' : (type === 'error' ? '#e74c3c' : '#f39c12');
    const icon = type === 'success' ? '✓' : (type === 'error' ? '✕' : '!');
    
    toast.innerHTML = `
        <div style="background:${bg}; color:#fff; padding:12px 24px; border-radius:10px; box-shadow:0 10px 30px rgba(0,0,0,0.15); display:flex; align-items:center; gap:12px; font-weight:600; font-family:'Inter', sans-serif; opacity:0; transform:translateX(50px); transition:all 0.4s cubic-bezier(0.68, -0.55, 0.265, 1.55); pointer-events:auto;">
            <div style="width:24px; height:24px; border-radius:50%; background:rgba(255,255,255,0.2); display:flex; align-items:center; justify-content:center; font-size:14px;">${icon}</div>
            ${message}
        </div>
    `;
    
    container.appendChild(toast);
    
    // Animate in
    setTimeout(() => {
        if (toast.firstElementChild) {
            toast.firstElementChild.style.opacity = '1';
            toast.firstElementChild.style.transform = 'translateX(0)';
        }
    }, 10);
    
    // Animate out & remove
    setTimeout(() => {
        if (toast.firstElementChild) {
            toast.firstElementChild.style.opacity = '0';
            toast.firstElementChild.style.transform = 'translateY(-20px)';
        }
        setTimeout(() => toast.remove(), 400);
    }, 3000);
}

// Injected Dropdown CSS ensuring 100% reliable Glassmorphism styling everywhere
function injectDropdownStyles() {
    if (document.getElementById('nb-dropdown-injected-styles')) return;
    const style = document.createElement('style');
    style.id = 'nb-dropdown-injected-styles';
    style.textContent = `
        .nb-user-dropdown-wrap {
            position: relative;
            user-select: none;
            display: inline-block;
        }
        .nb-user-trigger {
            display: inline-flex;
            align-items: center;
            gap: 10px;
            padding: 5px 14px 5px 6px;
            background: rgba(255, 255, 255, 0.95);
            border: 1px solid rgba(226, 232, 240, 0.95);
            border-radius: 999px;
            cursor: pointer;
            transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
            box-shadow: 0 2px 8px rgba(15, 23, 42, 0.05);
        }
        .nb-user-trigger:hover,
        .nb-user-dropdown-wrap.open .nb-user-trigger {
            background: #ffffff;
            border-color: #A7F3D0;
            box-shadow: 0 4px 16px rgba(16, 185, 129, 0.18);
        }
        .nb-user-avatar {
            width: 38px;
            height: 38px;
            border-radius: 50%;
            background: linear-gradient(135deg, #10B981 0%, #047857 100%);
            color: #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 1rem;
            font-weight: 800;
            letter-spacing: -0.5px;
            box-shadow: 0 0 0 2.5px rgba(16, 185, 129, 0.25), 0 3px 8px rgba(4, 120, 87, 0.25);
            flex-shrink: 0;
            overflow: hidden;
        }
        .nb-user-name {
            font-size: 0.92rem;
            font-weight: 700;
            color: #0F172A;
            max-width: 140px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            letter-spacing: -0.2px;
        }
        .nb-user-chevron {
            font-size: 0.75rem;
            color: #64748B;
            transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), color 0.2s ease;
        }
        .nb-user-dropdown-wrap.open .nb-user-chevron {
            transform: rotate(180deg);
            color: #059669;
        }
        .nb-user-dropdown-menu {
            position: absolute;
            top: calc(100% + 12px);
            right: 0;
            width: 310px;
            background: rgba(255, 255, 255, 0.96) !important;
            backdrop-filter: blur(16px) !important;
            -webkit-backdrop-filter: blur(16px) !important;
            border: 1px solid rgba(226, 232, 240, 0.95);
            border-radius: 18px;
            box-shadow: 0 20px 45px -12px rgba(15, 23, 42, 0.2), 0 0 0 1px rgba(0, 0, 0, 0.04), 0 8px 20px -4px rgba(16, 185, 129, 0.1);
            opacity: 0;
            visibility: hidden;
            transform: translateY(-8px) scale(0.97);
            transition: opacity 0.25s ease, transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), visibility 0.25s;
            z-index: 999999 !important;
            overflow: hidden;
        }
        .nb-user-dropdown-wrap.open .nb-user-dropdown-menu {
            opacity: 1 !important;
            visibility: visible !important;
            transform: translateY(0) scale(1) !important;
        }
        .nb-dropdown-header {
            padding: 16px 18px 14px;
            background: linear-gradient(180deg, rgba(236, 253, 245, 0.75) 0%, rgba(255, 255, 255, 0) 100%);
            border-bottom: 1px solid rgba(241, 245, 249, 0.95);
            text-align: left;
        }
        .nb-dropdown-user-fullname {
            font-size: 1rem;
            font-weight: 800;
            color: #0F172A;
            line-height: 1.3;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .nb-dropdown-user-email {
            font-size: 0.82rem;
            color: #64748B;
            margin-top: 3px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .nb-dropdown-badge {
            margin-top: 10px;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 4px 10px;
            background: #ECFDF5;
            border: 1px solid #A7F3D0;
            border-radius: 999px;
            color: #047857;
            font-size: 0.74rem;
            font-weight: 700;
            letter-spacing: -0.2px;
        }
        .nb-dropdown-list {
            padding: 8px;
            list-style: none;
            margin: 0;
            display: flex;
            flex-direction: column;
            gap: 2px;
        }
        .nb-dropdown-list li {
            margin: 0;
            padding: 0;
            width: 100%;
        }
        .nb-dropdown-item {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 10px 14px;
            border-radius: 12px;
            text-decoration: none;
            font-size: 0.9rem;
            font-weight: 600;
            color: #334155;
            transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
            width: 100%;
            box-sizing: border-box;
        }
        .nb-dropdown-item:hover {
            background: #F0FDF4;
            color: #047857;
            transform: translateX(3px);
        }
        .nb-dropdown-item-icon {
            width: 32px;
            height: 32px;
            border-radius: 9px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 0.9rem;
            flex-shrink: 0;
            transition: transform 0.2s ease;
        }
        .nb-dropdown-item:hover .nb-dropdown-item-icon {
            transform: scale(1.1);
        }
        .nb-dropdown-item-icon.profile { background: rgba(59, 130, 246, 0.12); color: #2563EB; }
        .nb-dropdown-item-icon.orders { background: rgba(245, 158, 11, 0.12); color: #D97706; }
        .nb-dropdown-item-icon.nutrition { background: rgba(16, 185, 129, 0.14); color: #059669; }
        .nb-dropdown-item-icon.settings { background: rgba(100, 116, 139, 0.12); color: #475569; }
        .nb-dropdown-item-icon.logout { background: rgba(239, 68, 68, 0.12); color: #EF4444; }
        .nb-dropdown-divider {
            height: 1px;
            background: rgba(241, 245, 249, 0.95);
            margin: 4px 8px;
        }
        .nb-dropdown-logout-btn {
            width: calc(100% - 16px);
            margin: 4px 8px 6px;
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 10px 14px;
            border-radius: 12px;
            background: transparent;
            border: none;
            color: #EF4444;
            font-size: 0.9rem;
            font-weight: 700;
            cursor: pointer;
            text-align: left;
            transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
            box-sizing: border-box;
        }
        .nb-dropdown-logout-btn:hover {
            background: #FEF2F2;
            color: #DC2626;
            transform: translateX(3px);
        }
    `;
    document.head.appendChild(style);
}

function checkAuth() {
    injectDropdownStyles();
    const token = getToken();
    const authDiv = document.getElementById('auth-buttons');
    if (!authDiv) return;

    if (token) {
        let storedName = localStorage.getItem('nutribite_user_name');
        let storedEmail = localStorage.getItem('nutribite_user_email');
        
        if (!storedName || !storedEmail) {
            const jwt = parseJwtPayload(token);
            if (jwt) {
                storedName = storedName || jwt['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] || jwt['name'] || jwt['unique_name'] || '';
                storedEmail = storedEmail || jwt['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'] || jwt['email'] || '';
            }
        }
        
        const displayName = storedName || 'Khách Hàng';
        const displayEmail = storedEmail || 'khachhang@nutribite.vn';
        const initial = (displayName.trim()[0] || 'N').toUpperCase();

        authDiv.innerHTML = `
            <div style="display:flex; align-items:center; gap:1.25rem;">
                <a href="cart.html" class="nb-cart-trigger" style="position:relative; color:#1E293B; display:flex; align-items:center; padding:8px; border-radius:50%; transition:all 0.2s;" title="Giỏ hàng NutriBite">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
                    <span id="cart-count" style="position:absolute; top:2px; right:0px; background:#EF4444; color:#fff; font-size:0.7rem; font-weight:800; border-radius:50%; min-width:18px; height:18px; padding:0 4px; display:flex; align-items:center; justify-content:center; box-shadow:0 2px 6px rgba(239,68,68,0.4);">0</span>
                </a>
                
                <div class="nb-user-dropdown-wrap" id="nb-user-dropdown-wrap">
                    <div class="nb-user-trigger" id="nb-user-trigger" onclick="toggleUserDropdown(event)" title="Tài khoản cá nhân">
                        <div class="nb-user-avatar" id="nb-header-avatar">${initial}</div>
                        <span class="nb-user-name" id="nb-header-name">${escapeHtml(displayName)}</span>
                        <i class="fa-solid fa-chevron-down nb-user-chevron"></i>
                    </div>

                    <div class="nb-user-dropdown-menu" id="nb-user-dropdown-menu">
                        <div class="nb-dropdown-header">
                            <div class="nb-dropdown-user-fullname" id="nb-dropdown-name">${escapeHtml(displayName)}</div>
                            <div class="nb-dropdown-user-email" id="nb-dropdown-email">${escapeHtml(displayEmail)}</div>
                            <div class="nb-dropdown-badge">
                                <span>🟢</span> Hạng Bạc - Thành viên Sống Khỏe
                            </div>
                        </div>

                        <ul class="nb-dropdown-list">
                            <li>
                                <a href="profile.html" class="nb-dropdown-item">
                                    <div class="nb-dropdown-item-icon profile">
                                        <i class="fa-solid fa-user"></i>
                                    </div>
                                    <span>Hồ sơ cá nhân & Thể trạng</span>
                                </a>
                            </li>
                            <li>
                                <a href="profile.html?tab=orders" class="nb-dropdown-item">
                                    <div class="nb-dropdown-item-icon orders">
                                        <i class="fa-solid fa-box-open"></i>
                                    </div>
                                    <span>Đơn hàng của tôi</span>
                                </a>
                            </li>
                            <li>
                                <a href="profile.html?tab=tdee" class="nb-dropdown-item">
                                    <div class="nb-dropdown-item-icon nutrition">
                                        <i class="fa-solid fa-chart-pie"></i>
                                    </div>
                                    <span>Chỉ số dinh dưỡng & TDEE</span>
                                </a>
                            </li>
                            <li>
                                <a href="profile.html?tab=settings" class="nb-dropdown-item">
                                    <div class="nb-dropdown-item-icon settings">
                                        <i class="fa-solid fa-gear"></i>
                                    </div>
                                    <span>Cài đặt tài khoản</span>
                                </a>
                            </li>
                        </ul>

                        <div class="nb-dropdown-divider"></div>

                        <button type="button" class="nb-dropdown-logout-btn" onclick="logout()">
                            <div class="nb-dropdown-item-icon logout">
                                <i class="fa-solid fa-arrow-right-from-bracket"></i>
                            </div>
                            <span>Đăng xuất</span>
                        </button>
                    </div>
                </div>
            </div>
        `;

        setTimeout(updateCartCount, 100);

        // Fetch fresh profile in background
        apiFetch('/Profile/me')
            .then(u => {
                if (u && u.fullName) {
                    localStorage.setItem('nutribite_user_name', u.fullName);
                    if (u.email) localStorage.setItem('nutribite_user_email', u.email);
                    const init = (u.fullName.trim()[0] || 'N').toUpperCase();
                    const av = document.getElementById('nb-header-avatar');
                    const hn = document.getElementById('nb-header-name');
                    const dn = document.getElementById('nb-dropdown-name');
                    const de = document.getElementById('nb-dropdown-email');
                    if (av) av.innerText = init;
                    if (hn) hn.innerText = u.fullName;
                    if (dn) dn.innerText = u.fullName;
                    if (de && u.email) de.innerText = u.email;
                }
            })
            .catch(() => {});
    } else {
        authDiv.innerHTML = `
            <a href="login.html" class="nb-btn-ghost btn btn-outline">Đăng nhập</a>
            <a href="register.html" class="nb-btn-pill-primary btn btn-primary">Đăng ký</a>
        `;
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
        let msg = 'Lỗi kết nối máy chủ';
        try {
            const raw = await res.text();
            try {
                const parsed = JSON.parse(raw);
                if (parsed.errors && typeof parsed.errors === 'object') {
                    const details = Object.entries(parsed.errors)
                        .map(([field, errs]) => `${field}: ${Array.isArray(errs) ? errs.join(', ') : errs}`)
                        .join(' | ');
                    msg = details || parsed.message || parsed.title || raw;
                } else {
                    msg = parsed.message || parsed.title || raw;
                }
            } catch {
                msg = raw || `Lỗi HTTP ${res.status}`;
            }
        } catch(e){}
        throw new Error(msg);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
}

// Helper to parse JWT
function parseJwtPayload(token) {
    try {
        if (!token || typeof token !== 'string') return null;
        const parts = token.split('.');
        if (parts.length < 2) return null;
        const base64Url = parts[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(atob(base64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
        return JSON.parse(jsonPayload);
    } catch (e) {
        return null;
    }
}

// ==========================================================================
// CART SYSTEM - SINGLE STANDARDIZED KEY 'nutribite_cart'
// ==========================================================================
const CART_STORAGE_KEY = 'nutribite_cart';
window.CART_STORAGE_KEY = CART_STORAGE_KEY;

// Helper to normalize item structure strictly adhering to:
// { id, name, price, imageUrl, calories, protein, carbs, fat, quantity }
function normalizeCartItem(item) {
    if (!item) return null;
    const id = Number(item.id || item.foodId || item.planId);
    if (!id && !item.name) return null;
    return {
        id: id,
        name: String(item.name || `Món ăn #${id}`),
        price: Number(item.price) || 0,
        imageUrl: item.imageUrl || item.img || '',
        calories: Number(item.calories) || 350,
        protein: Number(item.protein) || 25,
        carbs: Number(item.carbs) || 35,
        fat: Number(item.fat) || 10,
        quantity: Math.max(1, parseInt(item.quantity, 10) || 1)
    };
}

function getCart() {
    try {
        const raw = localStorage.getItem(CART_STORAGE_KEY);
        if (raw) {
            const list = JSON.parse(raw);
            if (Array.isArray(list)) {
                return list.map(normalizeCartItem).filter(Boolean);
            }
        }
    } catch(e) {}

    // Auto-migration from legacy keys if nutribite_cart is empty
    const legacyKeys = ['gw_cart', 'gw_cart_guest', 'gw_cart_user'];
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith('gw_cart_') && !legacyKeys.includes(k)) {
                legacyKeys.push(k);
            }
        }
    } catch (e) {}

    for (const lKey of legacyKeys) {
        try {
            const lRaw = localStorage.getItem(lKey);
            if (lRaw) {
                const lList = JSON.parse(lRaw);
                if (Array.isArray(lList) && lList.length > 0) {
                    const normalized = lList.map(normalizeCartItem).filter(Boolean);
                    if (normalized.length > 0) {
                        saveCart(normalized);
                        try { localStorage.removeItem(lKey); } catch (err) {}
                        return normalized;
                    }
                }
            }
        } catch (e) {}
    }

    return [];
}

function saveCart(cartItems) {
    const list = Array.isArray(cartItems) ? cartItems.map(normalizeCartItem).filter(Boolean) : [];
    try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(list));
    } catch(e) {
        console.error('Failed to save cart:', e);
    }
    cart = list;
    updateCartCount();
}

// Backward compatibility aliases
function getUserCart() { return getCart(); }
function saveUserCart(cartItems) { saveCart(cartItems); }
function getUserCartKey() { return CART_STORAGE_KEY; }

let cart = getCart();

function addToCart(foodId, name, price, qty = 1, extra = {}) {
    // Micro bounce animation on clicked button if triggered by event
    try {
        const evt = window.event;
        const btn = evt ? (evt.target.closest('button') || evt.target) : null;
        if (btn && btn.classList) {
            btn.classList.remove('bounce-click');
            void btn.offsetWidth;
            btn.classList.add('bounce-click');
        }
    } catch(e) {}

    // Check login status: Never force redirect. Show elegant popup modal!
    if (!getToken()) {
        showLoginRequiredModal();
        return;
    }

    const fid = Number(foodId);

    // Auto-resolve dish details when called as addToCart(id)
    if (typeof name === 'undefined' || typeof name === 'object') {
        const item = (window.topSellingDishes || []).find(f => f.id === fid)
                  || (window.allFoods || []).find(f => f.id === fid);
        if (item) {
            name = item.name;
            price = item.price;
            extra = {
                calories: item.calories,
                protein: item.protein,
                carbs: item.carbs,
                fat: item.fat,
                imageUrl: item.imageUrl
            };
        } else {
            name = `Món ăn #${fid}`;
            price = 65000;
        }
    }

    const currentCart = getCart();
    const existing = currentCart.find(f => f.id === fid);
    const addedQty = Math.max(1, parseInt(qty, 10) || 1);

    if (existing) {
        existing.quantity += addedQty;
        if (extra.calories) existing.calories = Number(extra.calories);
        if (extra.protein) existing.protein = Number(extra.protein);
        if (extra.carbs) existing.carbs = Number(extra.carbs);
        if (extra.fat) existing.fat = Number(extra.fat);
        if (extra.imageUrl) existing.imageUrl = extra.imageUrl;
        if (price) existing.price = Number(price);
    } else {
        currentCart.push({
            id: fid,
            name: String(name),
            price: Number(price) || 0,
            imageUrl: extra.imageUrl || '',
            calories: Number(extra.calories) || 350,
            protein: Number(extra.protein) || 25,
            carbs: Number(extra.carbs) || 35,
            fat: Number(extra.fat) || 10,
            quantity: addedQty
        });
    }

    saveCart(currentCart);
    showToast(`Đã thêm <b>${name}</b> vào giỏ hàng!`, 'success');

    // Bounce cart badge in header
    const badge = document.getElementById('cart-count');
    if (badge) {
        badge.classList.remove('bounce');
        void badge.offsetWidth;
        badge.classList.add('bounce');
    }
}

function clearCart() {
    try {
        localStorage.removeItem(CART_STORAGE_KEY);
        // Clear all legacy keys as well
        localStorage.removeItem('gw_cart');
        localStorage.removeItem('gw_cart_guest');
        localStorage.removeItem('gw_cart_user');
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (k && k.startsWith('gw_cart_')) localStorage.removeItem(k);
        }
    } catch(e) {}
    cart = [];
    updateCartCount();
}

function updateCartCount() {
    const el = document.getElementById('cart-count');
    if (el) {
        const currentCart = getCart();
        let count = 0;
        currentCart.forEach(c => count += (c.quantity || 1));
        el.innerText = count;
        el.style.display = count > 0 ? 'flex' : 'none';
    }
}

// ==========================================================================
// Smart Auto-hide Sticky Navbar on Scroll (Đồng bộ toàn diện tất cả các trang)
// ==========================================================================
function initSmartStickyNavbar() {
    if (window.__nbStickyNavbarInitialized) return;
    const navbar = document.querySelector('header.nb-navbar, header, .navbar, .sticky-nav');
    if (!navbar) return;
    window.__nbStickyNavbarInitialized = true;

    let lastScrollTop = window.pageYOffset || document.documentElement.scrollTop;
    const hideThreshold = 70;
    const deltaTolerance = 5;

    window.addEventListener('scroll', function() {
        let currentScroll = window.pageYOffset || document.documentElement.scrollTop;
        if (currentScroll < 0) currentScroll = 0;

        // Khi ở sát đỉnh trang
        if (currentScroll <= 30) {
            navbar.classList.remove('navbar-scrolled', 'scrolled', 'nb-nav-hidden');
            navbar.classList.add('nb-nav-visible');
            navbar.style.transform = 'translateY(0)';
            lastScrollTop = currentScroll;
            return;
        }

        navbar.classList.add('navbar-scrolled', 'scrolled');
        const diff = currentScroll - lastScrollTop;

        // Cuộn xuống: Ẩn thanh Navbar lên trên
        if (diff > deltaTolerance && currentScroll > hideThreshold) {
            navbar.style.transform = 'translateY(-100%)';
            navbar.classList.add('nb-nav-hidden');
            navbar.classList.remove('nb-nav-visible');
        }
        // Cuộn lên: Hiển thị lại thanh Navbar mượt mà
        else if (diff < -deltaTolerance) {
            navbar.style.transform = 'translateY(0)';
            navbar.classList.remove('nb-nav-hidden');
            navbar.classList.add('nb-nav-visible');
        }

        lastScrollTop = currentScroll;
    }, { passive: true });
}
window.setupNavbarScroll = initSmartStickyNavbar;

// ==========================================================================
// MODAL CẢNH BÁO ĐĂNG NHẬP KHI THÊM GIỎ HÀNG (Glassmorphism & Không Chuyển Trang)
// ==========================================================================
function showLoginRequiredModal() {
    let existing = document.getElementById('nb-login-modal-overlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'nb-login-modal-overlay';
    overlay.style.cssText = `
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.65);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        z-index: 99999;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1.5rem;
        opacity: 0;
        transition: opacity 0.25s ease;
    `;

    const redirectUrl = encodeURIComponent(window.location.href);

    overlay.innerHTML = `
        <div class="nb-login-modal-card" style="
            background: #FFFFFF;
            border: 1px solid #E2E8F0;
            border-radius: 24px;
            max-width: 440px;
            width: 100%;
            padding: 32px 28px;
            text-align: center;
            box-shadow: 0 25px 60px -15px rgba(15, 23, 42, 0.35);
            transform: scale(0.92) translateY(10px);
            transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
            position: relative;
            box-sizing: border-box;
            font-family: 'Inter', system-ui, -apple-system, sans-serif;
        ">
            <!-- Close Button -->
            <button type="button" class="nb-login-modal-close" onclick="closeLoginRequiredModal()" style="
                position: absolute;
                top: 18px;
                right: 18px;
                background: #F1F5F9;
                border: none;
                width: 34px;
                height: 34px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                color: #64748B;
                font-size: 1rem;
                font-weight: 700;
                transition: all 0.2s ease;
            " onmouseover="this.style.background='#E2E8F0'; this.style.color='#0F172A'" onmouseout="this.style.background='#F1F5F9'; this.style.color='#64748B'">✕</button>

            <!-- Icon Circle -->
            <div style="
                width: 68px;
                height: 68px;
                border-radius: 20px;
                background: linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%);
                border: 1px solid #A7F3D0;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 2rem;
                margin: 0 auto 18px;
                box-shadow: 0 8px 20px rgba(5, 150, 105, 0.15);
            ">🔒</div>

            <!-- Title -->
            <h3 style="
                margin: 0 0 10px;
                font-size: 1.35rem;
                font-weight: 850;
                color: #0F172A;
                letter-spacing: -0.3px;
            ">Đăng nhập để đặt món</h3>

            <!-- Body -->
            <p style="
                margin: 0 0 26px;
                font-size: 0.94rem;
                color: #64748B;
                line-height: 1.6;
            ">Vui lòng đăng nhập tài khoản để NutriBite lưu trữ giỏ hàng và theo dõi chỉ số Macro cho bạn.</p>

            <!-- Actions Row -->
            <div style="
                display: flex;
                gap: 12px;
                justify-content: center;
            ">
                <button type="button" onclick="closeLoginRequiredModal()" style="
                    flex: 1;
                    padding: 12px 18px;
                    border: 1.5px solid #CBD5E1;
                    border-radius: 12px;
                    background: #FFFFFF;
                    color: #475569;
                    font-size: 0.95rem;
                    font-weight: 700;
                    cursor: pointer;
                    transition: all 0.2s ease;
                " onmouseover="this.style.background='#F8FAFC'; this.style.borderColor='#94A3B8'" onmouseout="this.style.background='#FFFFFF'; this.style.borderColor='#CBD5E1'">Để sau</button>

                <a href="login.html?redirect=${redirectUrl}" style="
                    flex: 1.25;
                    padding: 12px 20px;
                    border: none;
                    border-radius: 12px;
                    background: linear-gradient(135deg, #059669 0%, #047857 100%);
                    color: #FFFFFF;
                    font-size: 0.95rem;
                    font-weight: 750;
                    text-decoration: none;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 6px;
                    box-shadow: 0 6px 18px rgba(5, 150, 105, 0.35);
                    cursor: pointer;
                    transition: all 0.25s ease;
                " onmouseover="this.style.transform='translateY(-1px)'; this.style.boxShadow='0 10px 22px rgba(5, 150, 105, 0.45)'" onmouseout="this.style.transform='none'; this.style.boxShadow='0 6px 18px rgba(5, 150, 105, 0.35)'">Đăng nhập ngay →</a>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);

    // Click outside to close
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeLoginRequiredModal();
    });

    // Escape key to close
    const escListener = (e) => {
        if (e.key === 'Escape') {
            closeLoginRequiredModal();
            window.removeEventListener('keydown', escListener);
        }
    };
    window.addEventListener('keydown', escListener);

    // Animate in
    requestAnimationFrame(() => {
        overlay.style.opacity = '1';
        const card = overlay.querySelector('.nb-login-modal-card');
        if (card) {
            card.style.transform = 'scale(1) translateY(0)';
        }
    });
}

function closeLoginRequiredModal() {
    const overlay = document.getElementById('nb-login-modal-overlay');
    if (!overlay) return;
    overlay.style.opacity = '0';
    const card = overlay.querySelector('.nb-login-modal-card');
    if (card) {
        card.style.transform = 'scale(0.92) translateY(10px)';
    }
    setTimeout(() => overlay.remove(), 250);
}

// ==========================================================================
// TÌM KIẾM ĐỒNG BỘ TRÊN HEADER & PHÍM TẮT CTRL + K TOÀN HỆ THỐNG
// ==========================================================================
function initGlobalHeaderSearch() {
    // 1. Phím tắt Ctrl + K / Cmd + K kích hoạt tìm kiếm
    window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            const searchInput = document.getElementById('quick-search-input') 
                             || document.querySelector('.search-box input')
                             || document.querySelector('.nb-search-pill input');
            if (searchInput) {
                e.preventDefault();
                searchInput.focus();
                searchInput.select();
            }
        }
    });

    // 2. Lắng nghe phím Enter và submit trên form tìm kiếm
    const searchInput = document.getElementById('quick-search-input');
    const searchForm = document.getElementById('nb-header-search-form');

    if (searchInput) {
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                handleHeaderSearch();
            }
        });
    }

    if (searchForm) {
        searchForm.addEventListener('submit', (e) => {
            e.preventDefault();
            handleHeaderSearch();
        });
    }
}

// Hàm kích hoạt tìm kiếm đồng bộ
function handleHeaderSearch() {
    const input = document.getElementById('quick-search-input')
               || document.querySelector('.search-box input')
               || document.querySelector('.nb-search-pill input');
    const query = input ? input.value.trim() : '';

    const path = window.location.pathname.toLowerCase();
    const isMenuPage = path.endsWith('menu.html') || path.endsWith('/menu');

    if (isMenuPage) {
        const menuSearchInput = document.getElementById('menu-search-input');
        if (menuSearchInput) {
            menuSearchInput.value = query;
            if (typeof applyFiltersAndRender === 'function') {
                applyFiltersAndRender(1);
            }
            menuSearchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }
    }

    // Trên các trang khác: chuyển hướng sang menu.html kèm query
    if (query) {
        window.location.href = `menu.html?search=${encodeURIComponent(query)}`;
    } else {
        window.location.href = 'menu.html';
    }
}

// Global Export
window.showLoginRequiredModal = showLoginRequiredModal;
window.closeLoginRequiredModal = closeLoginRequiredModal;
window.handleHeaderSearch = handleHeaderSearch;

document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    updateCartCount();
    initSmartStickyNavbar();
    initGlobalHeaderSearch();
});

