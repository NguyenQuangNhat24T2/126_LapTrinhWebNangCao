/* ==========================================================================
   NutriBite - Modern Health-Tech JavaScript Controller
   Covers Sections 1 to 9: Live API Menu, Quick Calculator, Search, Animations
   ========================================================================== */

let allFoods = [];
let activeCategory = 'all';
let maxCalories = 900;
let searchQuery = '';

document.addEventListener('DOMContentLoaded', async () => {
    // 1. Auth & Cart Check
    if (typeof checkAuth === 'function') checkAuth();
    if (typeof updateCartCount === 'function') updateCartCount();

    // 2. Initialize Features
    initStickyNavbar();
    initCounters();
    initHeaderSearch();
    initNutritionCalculator();
    loadTopSellingDishes(); // Best Seller Section 5 (RESTful API)
    await loadLiveMenu();
    loadNutritionNews();
    loadReviewHighlights();
    initScrollReveal();
});

/* ==========================================================================
   1. STICKY NAVBAR SCROLL LISTENER (Ẩn khi cuộn xuống, hiện ngay khi kéo lên)
   ========================================================================== */
function initStickyNavbar() {
    if (typeof initSmartStickyNavbar === 'function') {
        initSmartStickyNavbar();
    }
}

/* ==========================================================================
   2. SOCIAL PROOF LIVE COUNTER ANIMATION
   ========================================================================== */
function initCounters() {
    const counterElements = document.querySelectorAll('.nb-counter');
    if (!counterElements.length) return;

    let animated = false;
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting && !animated) {
                animated = true;
                counterElements.forEach(el => {
                    const target = parseInt(el.getAttribute('data-target'), 10);
                    const prefix = el.getAttribute('data-prefix') || '';
                    const suffix = el.getAttribute('data-suffix') || '';
                    let current = 0;
                    const step = Math.max(1, Math.floor(target / 45));
                    
                    const timer = setInterval(() => {
                        current += step;
                        if (current >= target) {
                            current = target;
                            clearInterval(timer);
                        }
                        el.innerText = `${prefix}${current.toLocaleString()}${suffix}`;
                    }, 30);
                });
            }
        });
    }, { threshold: 0.3 });

    const proofBar = document.querySelector('.nb-social-proof');
    if (proofBar) observer.observe(proofBar);
}

/* ==========================================================================
   3. HEADER DIRECT SEARCH (Nhấn Enter để chuyển sang trang thực đơn)
   ========================================================================== */
function initHeaderSearch() {
    const searchInput = document.getElementById('quick-search-input');
    const searchForm = document.getElementById('nb-header-search-form');
    if (!searchInput) return;

    // Ctrl + K or Cmd + K trigger
    window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            searchInput.focus();
            searchInput.select();
        }
    });

    // Enter to navigate to menu.html with search query
    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleHeaderSearch();
        }
    });

    if (searchForm) {
        searchForm.addEventListener('submit', (e) => {
            e.preventDefault();
            handleHeaderSearch();
        });
    }

    window.handleHeaderSearch = function() {
        const query = searchInput ? searchInput.value.trim() : '';
        if (query) {
            window.location.href = `menu.html?q=${encodeURIComponent(query)}`;
        } else {
            window.location.href = 'menu.html';
        }
    };
}

/* ==========================================================================
   4. INTERACTIVE NUTRITION CALCULATOR (Quick Widget)
   ========================================================================== */
function initNutritionCalculator() {
    const form = document.getElementById('nutrition-calc-form');
    if (!form) return;

    form.addEventListener('submit', (e) => {
        e.preventDefault();

        const gender = document.getElementById('calc-gender').value;
        const height = parseFloat(document.getElementById('calc-height').value) || 170;
        const weight = parseFloat(document.getElementById('calc-weight').value) || 65;
        const activity = parseFloat(document.getElementById('calc-activity').value) || 1.375;
        const goal = document.getElementById('calc-goal').value;

        // Mifflin-St Jeor Equation (Approx age 25)
        let bmr = 10 * weight + 6.25 * height - 5 * 25;
        bmr = gender === 'male' ? bmr + 5 : bmr - 161;

        const tdee = Math.round(bmr * activity);
        let targetCalories = tdee;

        if (goal === 'giam-mo') {
            targetCalories = tdee - 450;
        } else if (goal === 'tang-co') {
            targetCalories = tdee + 350;
        }

        // Macros calculation
        const protein = Math.round(weight * 2.0); // 2g per kg
        const fat = Math.round((targetCalories * 0.25) / 9);
        const carbs = Math.round((targetCalories - (protein * 4 + fat * 9)) / 4);

        // Display Result Box
        const resultBox = document.getElementById('calc-result-box');
        const calResultEl = document.getElementById('calc-result-cal');
        const macroResultEl = document.getElementById('calc-result-macros');

        if (resultBox && calResultEl && macroResultEl) {
            calResultEl.innerText = `${targetCalories.toLocaleString()} Kcal / ngày`;
            macroResultEl.innerHTML = `🥩 Đạm: <b>${protein}g</b> &bull; 🍞 Tinh bột: <b>${carbs}g</b> &bull; 🥑 Béo: <b>${fat}g</b>`;
            resultBox.classList.add('show');
            resultBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }

        // Apply calorie filter if slider exists
        const maxMealCalories = Math.min(850, Math.max(300, Math.round(targetCalories / 3)));
        maxCalories = maxMealCalories;

        window.lastNutritionCalculation = {
            calories: targetCalories,
            protein,
            carbs,
            fat,
            maxMealCalories,
            goal
        };

        const slider = document.getElementById('cal-range-slider');
        const sliderLabel = document.getElementById('cal-range-label');
        if (slider && sliderLabel) {
            slider.value = maxCalories;
            sliderLabel.innerText = `${maxCalories} Kcal`;
        }

        // Match category tab
        if (goal === 'giam-mo') setCategoryFilter('Giảm cân');
        else if (goal === 'tang-co') setCategoryFilter('Tăng cơ');
        else if (goal === 'eat-clean') setCategoryFilter('Eat Clean');
        else filterAndRenderFoods();
    });
}

// Function to handle "Áp dụng vào thực đơn & Chọn món" button
function applyCalcAndScroll() {
    let calc = window.lastNutritionCalculation;
    if (!calc) {
        const gender = document.getElementById('calc-gender')?.value || 'male';
        const height = parseFloat(document.getElementById('calc-height')?.value) || 170;
        const weight = parseFloat(document.getElementById('calc-weight')?.value) || 65;
        const activity = parseFloat(document.getElementById('calc-activity')?.value) || 1.375;
        const goal = document.getElementById('calc-goal')?.value || 'duy-tri';

        let bmr = 10 * weight + 6.25 * height - 5 * 25;
        bmr = gender === 'male' ? bmr + 5 : bmr - 161;
        let targetCalories = Math.round(bmr * activity);
        if (goal === 'giam-mo') targetCalories -= 450;
        else if (goal === 'tang-co') targetCalories += 350;

        const protein = Math.round(weight * 2.0);
        const fat = Math.round((targetCalories * 0.25) / 9);
        const carbs = Math.round((targetCalories - (protein * 4 + fat * 9)) / 4);
        const maxMealCalories = Math.min(850, Math.max(300, Math.round(targetCalories / 3)));

        calc = { calories: targetCalories, protein, carbs, fat, maxMealCalories, goal };
        window.lastNutritionCalculation = calc;
    }

    const params = new URLSearchParams({
        calories: String(calc.calories),
        protein: String(calc.protein),
        carbs: String(calc.carbs),
        fat: String(calc.fat),
        maxMealCalories: String(calc.maxMealCalories),
        goal: String(calc.goal || 'duy-tri')
    });
    window.location.href = `recommendations.html?${params.toString()}`;
}

/* ==========================================================================
   5. TOP SELLING DISHES (Section 5: Signature Best Sellers from Database)
   ========================================================================== */
function renderTopSellingSkeletons() {
    const container = document.getElementById('top-dishes-container');
    if (!container) return;

    container.innerHTML = [1, 2, 3].map(() => `
        <div class="best-seller-skeleton-card">
            <div class="skeleton-shimmer skeleton-thumb"></div>
            <div style="padding: 0.5rem 0.2rem;">
                <div class="skeleton-shimmer skeleton-rating" style="margin-bottom: 0.7rem;"></div>
                <div class="skeleton-shimmer skeleton-title" style="margin-bottom: 1rem;"></div>
                <div class="skeleton-shimmer skeleton-macros" style="margin-bottom: 1.2rem;"></div>
                <div class="skeleton-footer">
                    <div class="skeleton-shimmer skeleton-price"></div>
                    <div class="skeleton-shimmer skeleton-btn"></div>
                </div>
            </div>
        </div>
    `).join('');
}

async function loadReviewHighlights() {
    const grid = document.getElementById('home-reviews-grid');
    if (!grid) return;

    try {
        const res = await fetch('/api/Reviews/highlights');
        const list = res.ok ? await res.json() : [];
        if (!Array.isArray(list) || list.length === 0) {
            grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; color:#94A3B8;">Đang cập nhật đánh giá từ khách hàng...</div>';
            return;
        }

        grid.innerHTML = list.slice(0, 3).map(r => {
            const stars = '★'.repeat(Math.min(5, Math.max(1, r.rating || 5)));
            const dateStr = r.createdAt ? new Date(r.createdAt).toLocaleDateString('vi-VN') : '';
            const cleanComment = String(r.comment || '').replace(/\[TAGS:\s*([^\]]+)\]\s*/i, (_, tags) => `${tags} • `);
            return `
                <div style="background:#FFFFFF; border:1px solid #E2E8F0; border-radius:20px; padding:1.5rem; box-shadow:0 6px 20px rgba(15,23,42,0.04); display:flex; flex-direction:column; gap:10px;">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <span style="color:#F59E0B; font-size:1.05rem; letter-spacing:2px;">${stars}</span>
                        <span style="font-size:0.78rem; color:#94A3B8;">${dateStr}</span>
                    </div>
                    <p style="font-size:0.92rem; color:#334155; line-height:1.55; margin:0; flex:1;">"${escapeHtml(cleanComment)}"</p>
                    <div style="border-top:1px dashed #E2E8F0; padding-top:10px; display:flex; justify-content:space-between; align-items:center; gap:8px;">
                        <strong style="font-size:0.88rem; color:#0F172A;">👤 ${escapeHtml(r.customerName || 'Khách hàng NutriBite')}</strong>
                        <span style="font-size:0.78rem; color:#059669; font-weight:700;">🥗 ${escapeHtml(r.foodName || '')}</span>
                    </div>
                </div>
            `;
        }).join('');
    } catch (e) {
        console.warn('Could not load review highlights:', e);
    }
}

async function loadTopSellingDishes() {
    const container = document.getElementById('top-dishes-container');
    if (!container) return;

    // 1. Hiển thị 3 khung Skeleton Card mờ hiệu ứng shimmer chuyển cảnh
    renderTopSellingSkeletons();

    try {
        let foods = [];
        if (typeof apiFetch === 'function') {
            try {
                foods = await apiFetch('/Foods');
            } catch (e) {
                const res = await fetch('/api/Foods');
                if (res.ok) foods = await res.json();
            }
        } else {
            const res = await fetch('/api/Foods');
            if (res.ok) foods = await res.json();
        }

        if (!Array.isArray(foods) || foods.length === 0) {
            container.innerHTML = `
                <div style="grid-column: 1/-1; text-align: center; padding: 3rem; color: #64748B;">
                    <i class="fa-solid fa-bowl-food" style="font-size: 2.2rem; color: #CBD5E1; margin-bottom: 0.8rem;"></i>
                    <p style="font-size: 1.05rem;">Hiện chưa có món ăn trong thực đơn.</p>
                </div>
            `;
            return;
        }

        // Lấy 3 món ăn đầu tiên từ CSDL thực tế
        const top3 = foods.slice(0, 3);
        window.topSellingDishes = top3;

        const defaultFallbacks = [
            'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=700&q=80',
            'https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=700&q=80',
            'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=700&q=80'
        ];

        const rankLabels = ['#1', '#2', '#3'];

        container.innerHTML = top3.map((item, idx) => {
            const fallbackImg = defaultFallbacks[idx % defaultFallbacks.length];
            const imgSrc = (item.imageUrl && item.imageUrl.trim().length > 0) ? item.imageUrl : fallbackImg;
            const rankClass = `rank-${idx + 1}`;
            const rankLabel = rankLabels[idx] || `#${idx + 1}`;
            const cal = Math.round(item.calories || 0);
            const protein = Math.round(item.protein || 0);
            const carbs = Math.round(item.carbs || 0);
            const fat = Math.round(item.fat || 0);
            const priceFormatted = Number(item.price || 0).toLocaleString('vi-VN');

            return `
                <div class="best-seller-card nb-reveal nb-delay-${idx + 1}">
                    <div class="best-seller-thumb">
                        <img src="${imgSrc}" 
                             alt="${escapeHtml(item.name)}" 
                             loading="lazy" 
                             onerror="this.onerror=null; this.src='${fallbackImg}';">
                        <div class="best-seller-rank-badge ${rankClass}">👑 BEST SELLER ${rankLabel}</div>
                        <div class="best-seller-cal-badge">🔥 ${cal} Kcal</div>
                    </div>
                    <div class="best-seller-content">
                        <div class="best-seller-rating">
                            <span class="stars">⭐⭐⭐⭐⭐</span>
                            <strong class="score">4.9</strong>
                            <span class="sold">(200+ đã bán)</span>
                        </div>
                        <h3 class="best-seller-title">${escapeHtml(item.name)}</h3>

                        <div class="best-seller-macros">
                            <div class="best-seller-macro-item">
                                <strong>${protein}g</strong>
                                <span>🥩 Đạm</span>
                            </div>
                            <div class="best-seller-macro-item">
                                <strong>${carbs}g</strong>
                                <span>🍞 Carbs</span>
                            </div>
                            <div class="best-seller-macro-item">
                                <strong>${fat}g</strong>
                                <span>🥑 Béo</span>
                            </div>
                        </div>

                        <div class="best-seller-footer">
                            <div class="best-seller-price">${priceFormatted} đ</div>
                            <button type="button" 
                                    class="best-seller-btn-add" 
                                    onclick="addToCart(${item.id})" 
                                    aria-label="Thêm nhanh ${escapeHtml(item.name)}">
                                <i class="fa-solid fa-plus"></i> Thêm nhanh
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        if (typeof initScrollReveal === 'function') {
            initScrollReveal();
        }
    } catch (err) {
        console.error('Lỗi khi tải top dishes:', err);
        container.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 2.5rem; color: #EF4444;">
                <i class="fa-solid fa-triangle-exclamation" style="font-size: 1.8rem; margin-bottom: 0.6rem;"></i>
                <p>Không thể kết nối đến máy chủ thực đơn. Vui lòng thử lại sau.</p>
            </div>
        `;
    }
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

/* ==========================================================================
   6. LIVE NUTRITION MENU (RESTful API & Filter Grid)
   ========================================================================== */
async function loadLiveMenu() {
    const grid = document.getElementById('live-food-grid');
    if (!grid) return;

    try {
        const foods = await apiFetch('/Foods');
        allFoods = foods || [];
        filterAndRenderFoods();
    } catch(err) {
        grid.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 3rem; color: #EF4444;">
                <i class="fa-solid fa-triangle-exclamation" style="font-size: 2rem; margin-bottom: 0.8rem;"></i>
                <p>Không thể kết nối đến máy chủ thực đơn. Vui lòng thử lại sau.</p>
            </div>
        `;
    }
}

function setCategoryFilter(category) {
    activeCategory = category;

    // Update active pill UI
    document.querySelectorAll('.nb-filter-pill').forEach(btn => {
        if (btn.getAttribute('data-category') === category) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });

    filterAndRenderFoods();
}

function updateCalorieFilter(value) {
    maxCalories = parseInt(value, 10);
    const label = document.getElementById('cal-range-label');
    if (label) label.innerText = `${maxCalories} Kcal`;
    filterAndRenderFoods();
}

function filterAndRenderFoods() {
    const grid = document.getElementById('live-food-grid');
    if (!grid) return;

    let filtered = allFoods.filter(f => {
        const calories = f.calories || 450;
        const matchesCal = calories <= maxCalories;
        
        let matchesCat = true;
        if (activeCategory !== 'all') {
            const catName = (f.categoryName || '').toLowerCase();
            const filterName = activeCategory.toLowerCase();
            matchesCat = catName.includes(filterName) || filterName.includes(catName);
        }

        let matchesSearch = true;
        if (searchQuery) {
            const name = (f.name || '').toLowerCase();
            const catName = (f.categoryName || '').toLowerCase();
            matchesSearch = name.includes(searchQuery) || catName.includes(searchQuery);
        }

        return matchesCal && matchesCat && matchesSearch;
    });

    if (filtered.length === 0) {
        grid.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 4rem 1rem; color: #64748B;">
                <i class="fa-solid fa-bowl-rice" style="font-size: 2.5rem; color: #CBD5E1; margin-bottom: 1rem;"></i>
                <h4 style="font-size: 1.3rem; color: #0F172A; margin: 0 0 0.5rem;">Không tìm thấy món ăn phù hợp</h4>
                <p>Hãy thử tăng ngưỡng Calo hoặc đổi bộ lọc danh mục sang "Tất cả".</p>
                <button onclick="resetMenuFilters()" class="nb-btn-pill-primary" style="margin-top: 1rem;">Đặt lại bộ lọc</button>
            </div>
        `;
        return;
    }

    const defaultImages = [
        'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80',
        'https://images.unsplash.com/photo-1498837167922-ddd27525d352?auto=format&fit=crop&w=600&q=80',
        'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=600&q=80',
        'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=600&q=80',
        'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=600&q=80',
        'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=600&q=80'
    ];

    grid.innerHTML = filtered.map((f, idx) => {
        const img = f.imageUrl || defaultImages[idx % defaultImages.length];
        const cal = f.calories || 450;
        const protein = f.protein || 32;
        const carbs = f.carbs || 45;
        const fat = f.fat || 12;
        const catName = f.categoryName || 'Macro Chuẩn';
        const priceFormatted = (f.price || 65000).toLocaleString('vi-VN');

        return `
            <div class="nb-food-card nb-reveal">
                <div class="nb-food-thumb">
                    <img src="${img}" alt="${f.name}" loading="lazy">
                    <div class="nb-food-tag-time"><i class="fa-regular fa-clock"></i> 15-20 phút</div>
                    <div class="nb-food-tag-diet"><i class="fa-solid fa-leaf"></i> Clean</div>
                </div>
                <div class="nb-food-body">
                    <div class="nb-food-cat">${catName}</div>
                    <h3 class="nb-food-title">${f.name}</h3>
                    
                    <div class="nb-macro-grid">
                        <div class="nb-macro-cell">
                            <strong>${cal}</strong>
                            <span>Kcal</span>
                        </div>
                        <div class="nb-macro-cell">
                            <strong>${protein}g</strong>
                            <span>Đạm</span>
                        </div>
                        <div class="nb-macro-cell">
                            <strong>${carbs}g</strong>
                            <span>Carbs</span>
                        </div>
                        <div class="nb-macro-cell">
                            <strong>${fat}g</strong>
                            <span>Béo</span>
                        </div>
                    </div>

                    <div class="nb-food-footer">
                        <div class="nb-food-price">${priceFormatted} đ</div>
                        <div class="nb-food-rating">★ 4.9 <span>(1.2k)</span></div>
                    </div>

                    <div class="nb-food-actions">
                        <a href="food-detail.html?id=${f.id}" class="nb-btn-food-detail">Chi tiết</a>
                        <button onclick="handleAddToCart(${f.id}, '${f.name}', ${f.price || 65000}, event)" class="nb-btn-food-add">
                            <i class="fa-solid fa-plus"></i> Thêm vào giỏ
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    // Trigger reveal for new items
    initScrollReveal();
}

function resetMenuFilters() {
    activeCategory = 'all';
    maxCalories = 900;
    searchQuery = '';
    
    const slider = document.getElementById('cal-range-slider');
    const label = document.getElementById('cal-range-label');
    const searchInput = document.getElementById('quick-search-input');
    
    if (slider) slider.value = 900;
    if (label) label.innerText = '900 Kcal';
    if (searchInput) searchInput.value = '';

    document.querySelectorAll('.nb-filter-pill').forEach(btn => {
        if (btn.getAttribute('data-category') === 'all') btn.classList.add('active');
        else btn.classList.remove('active');
    });

    filterAndRenderFoods();
}

/* Micro-Animation for Cart Addition (Bắt buộc đăng nhập) */
function handleAddToCart(id, name, price, event) {
    if (typeof getToken === 'function' && !getToken()) {
        if (typeof showLoginRequiredModal === 'function') {
            showLoginRequiredModal();
        } else if (typeof showToast === 'function') {
            showToast('Vui lòng đăng nhập tài khoản để thêm món vào giỏ hàng!', 'warning');
        }
        return;
    }

    // Default mock macro for the 3 featured home dishes
    let extra = { calories: 350, protein: 30, carbs: 35, fat: 10 };
    if (id === 1) extra = { calories: 380, protein: 42, carbs: 18, fat: 8, imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80' };
    if (id === 2) extra = { calories: 420, protein: 36, carbs: 12, fat: 18, imageUrl: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=600&q=80' };
    if (id === 3) extra = { calories: 310, protein: 28, carbs: 22, fat: 6, imageUrl: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=600&q=80' };

    if (typeof addToCart === 'function') {
        addToCart(id, name, price, 1, extra);
    }

    // Micro bounce animation on cart badge
    const badge = document.getElementById('cart-count');
    if (badge) {
        badge.classList.remove('bounce');
        void badge.offsetWidth; // Trigger reflow
        badge.classList.add('bounce');
    }
}

/* ==========================================================================
   6. DYNAMIC NUTRITION NEWS (Section 8)
   ========================================================================== */
function loadNutritionNews() {
    const container = document.getElementById('nutrition-news-grid');
    if (!container) return;

    const newsData = [
        {
            title: "Tối ưu hóa Macro: Bí quyết tăng cơ nạc không tích mỡ thừa",
            excerpt: "Hiểu rõ vai trò của Protein sinh học cao và thời điểm nạp tinh bột hấp thu chậm quanh giờ tập luyện.",
            tag: "Kiến thức Macro",
            source: "Nguồn: Vinmec",
            url: "https://www.vinmec.com/vie/bai-viet/xay-dung-che-do-tang-co-giam-mo-hop-ly-lanh-manh-vi",
            date: "30 Tháng 10, 2026",
            readTime: "4 phút đọc",
            image: "https://images.unsplash.com/photo-1517838277536-f5f99be501cd?auto=format&fit=crop&w=600&q=80"
        },
        {
            title: "Thâm hụt Calo an toàn: Giảm mỡ bền vững mà không bị kiệt sức",
            excerpt: "Cách thiết lập mức Deficit từ 300 - 500 Kcal mỗi ngày kết hợp cùng thực đơn giàu vi chất chống mất cơ.",
            tag: "Giảm cân khoa học",
            source: "Nguồn: BVĐK Tâm Anh",
            url: "https://tamanhhospital.vn/tham-hut-calo/",
            date: "28 Tháng 10, 2026",
            readTime: "5 phút đọc",
            image: "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=600&q=80"
        },
        {
            title: "Chế độ Eat Clean chuẩn văn phòng: Đủ năng lượng cả ngày dài",
            excerpt: "Giải pháp cho bữa ăn trưa nhẹ bụng, loại bỏ cảm giác uể oải giờ chiều và cân bằng chỉ số đường huyết.",
            tag: "Lối sống Healthy",
            source: "Nguồn: Vinmec",
            url: "https://www.vinmec.com/vie/bai-viet/che-do-eat-clean-la-gi-vi",
            date: "25 Tháng 10, 2026",
            readTime: "3 phút đọc",
            image: "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=600&q=80"
        }
    ];

    container.innerHTML = newsData.map(item => `
        <article class="nb-news-card nb-reveal">
            <a href="${item.url}" target="_blank" rel="noopener noreferrer" class="nb-news-thumb" style="display: block;">
                <img src="${item.image}" alt="${item.title}" loading="lazy">
            </a>
            <div class="nb-news-body">
                <div class="nb-news-meta">
                    <span class="nb-news-tag">${item.tag}</span>
                    <span style="font-size: 0.76rem; font-weight: 700; color: #059669;">${item.source}</span>
                </div>
                <a href="${item.url}" target="_blank" rel="noopener noreferrer" style="text-decoration: none; color: inherit;">
                    <h3 class="nb-news-title">${item.title}</h3>
                </a>
                <p class="nb-news-excerpt">${item.excerpt}</p>
                <div style="display: flex; justify-content: space-between; align-items: center; margin-top: auto;">
                    <a href="${item.url}" target="_blank" rel="noopener noreferrer" class="nb-news-read">Đọc bài viết ↗</a>
                    <span style="font-size: 0.78rem; color: #94A3B8;"><i class="fa-regular fa-clock"></i> ${item.readTime}</span>
                </div>
            </div>
        </article>
    `).join('');
}

async function loadReviewHighlights() {
    const grid = document.getElementById('home-reviews-grid');
    if (!grid) return;

    try {
        const res = await fetch('/api/Reviews/highlights');
        const list = res.ok ? await res.json() : [];
        if (!Array.isArray(list) || list.length === 0) {
            grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; color:#94A3B8;">Đang cập nhật đánh giá từ khách hàng...</div>';
            return;
        }

        grid.innerHTML = list.slice(0, 3).map(r => {
            const stars = '★'.repeat(Math.min(5, Math.max(1, r.rating || 5)));
            const dateStr = r.createdAt ? new Date(r.createdAt).toLocaleDateString('vi-VN') : '';
            const cleanComment = String(r.comment || '').replace(/\[TAGS:\s*([^\]]+)\]\s*/i, (_, tags) => `${tags} • `);
            return `
                <div style="background:#FFFFFF; border:1px solid #E2E8F0; border-radius:20px; padding:1.5rem; box-shadow:0 6px 20px rgba(15,23,42,0.04); display:flex; flex-direction:column; gap:10px;">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <span style="color:#F59E0B; font-size:1.05rem; letter-spacing:2px;">${stars}</span>
                        <span style="font-size:0.78rem; color:#94A3B8;">${dateStr}</span>
                    </div>
                    <p style="font-size:0.92rem; color:#334155; line-height:1.55; margin:0; flex:1;">"${escapeHtml(cleanComment)}"</p>
                    <div style="border-top:1px dashed #E2E8F0; padding-top:10px; display:flex; justify-content:space-between; align-items:center; gap:8px;">
                        <strong style="font-size:0.88rem; color:#0F172A;">👤 ${escapeHtml(r.customerName || 'Khách hàng NutriBite')}</strong>
                        <span style="font-size:0.78rem; color:#059669; font-weight:700;">🥗 ${escapeHtml(r.foodName || '')}</span>
                    </div>
                </div>
            `;
        }).join('');
    } catch (e) {
        console.warn('Could not load review highlights:', e);
    }
}

/* ==========================================================================
   7. SCROLL REVEAL OBSERVER
   ========================================================================== */
function initScrollReveal() {
    const observerOptions = {
        threshold: 0.08,
        rootMargin: "0px 0px -40px 0px"
    };

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('active');
                observer.unobserve(entry.target);
            }
        });
    }, observerOptions);

    document.querySelectorAll('.nb-reveal:not(.active)').forEach(el => observer.observe(el));
}
