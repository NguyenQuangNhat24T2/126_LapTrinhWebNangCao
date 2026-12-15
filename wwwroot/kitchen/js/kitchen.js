document.addEventListener('DOMContentLoaded', async () => {
    const token = getToken();
    if (!token) { window.location.href = '../login.html'; return; }
    
    try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        const role = payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'];
        if (role !== 'KitchenStaff' && role !== 'Admin' && role !== 'Manager') {
            alert('Bạn không có quyền truy cập trang dành cho Đầu Bếp!');
            window.location.href = '../index.html';
            return;
        }
    } catch(e) { window.location.href = '../login.html'; return; }

    initLiveClock();
    setupSPATabs();
    initInventoryData();
    loadKitchenSettings();
    await loadProfile();
    await loadKitchenOrders();
    await loadMealPrep();
    await loadKitchenMenu();
    setupKdsAutoRefresh();

    // Deep link via hash (e.g. #tab=mealprep)
    const hash = window.location.hash.replace('#', '');
    if (hash && ['orders', 'mealprep', 'inventory', 'menu', 'settings'].includes(hash)) {
        switchTab(hash);
    }
});

let kdsRefreshIntervalId = null;
function setupKdsAutoRefresh() {
    if (kdsRefreshIntervalId) {
        clearInterval(kdsRefreshIntervalId);
        kdsRefreshIntervalId = null;
    }
    const settings = getKitchenSettings();
    const sec = parseInt(settings.autoRefresh !== undefined ? settings.autoRefresh : 10, 10);
    if (sec > 0) {
        kdsRefreshIntervalId = setInterval(() => {
            const activeTab = document.querySelector('.nav-links a.active');
            const tabName = activeTab ? activeTab.getAttribute('data-tab') : '';
            if (tabName === 'orders') {
                loadKitchenOrders(true);
            } else if (tabName === 'mealprep') {
                loadMealPrep();
            }
        }, sec * 1000);
    }
}

// ==========================================
// GLOBAL STATE
// ==========================================
let allKitchenOrders = [];
let allMealSubscriptions = [];
let allFoodsList = [];
let currentKdsFilter = 'all';
let currentPrepShiftFilter = 'all';
let showLowStockOnly = false;
let previousOrderCount = null;

// Standard EatClean Nutrition Menu for Meal Prep (7 Days)
const NUTRITION_PLAN_MEALS = {
    mon: [
        { type: "Bữa Sáng", name: "Trứng & bánh mì nguyên cám", calories: 300, protein: 18, carbs: 28, fat: 12 },
        { type: "Bữa Trưa", name: "Cơm gạo lứt ức gà áp chảo", calories: 350, protein: 35, carbs: 40, fat: 5 },
        { type: "Bữa Tối", name: "Salad ngũ sắc tôm áp chảo", calories: 260, protein: 26, carbs: 15, fat: 6 }
    ],
    tue: [
        { type: "Bữa Sáng", name: "Overnight Oats hạnh nhân & dâu", calories: 300, protein: 12, carbs: 45, fat: 8 },
        { type: "Bữa Trưa", name: "Cơm gạo lứt bò áp chảo măng tây", calories: 400, protein: 32, carbs: 38, fat: 10 },
        { type: "Bữa Tối", name: "Salad bơ trứng luộc sốt mè rang", calories: 220, protein: 16, carbs: 15, fat: 10 }
    ],
    wed: [
        { type: "Bữa Sáng", name: "Sinh tố bơ chuối Protein", calories: 300, protein: 16, carbs: 30, fat: 12 },
        { type: "Bữa Trưa", name: "Salad cá ngừ áp chảo sốt chanh", calories: 320, protein: 32, carbs: 14, fat: 8 },
        { type: "Bữa Tối", name: "Wrap ức gà cuộn rau củ", calories: 320, protein: 26, carbs: 32, fat: 8 }
    ],
    thu: [
        { type: "Bữa Sáng", name: "Khoai lang mật & trứng ốp lòng đào", calories: 250, protein: 14, carbs: 35, fat: 6 },
        { type: "Bữa Trưa", name: "Ức gà áp chảo hương thảo & quinoa", calories: 350, protein: 38, carbs: 30, fat: 6 },
        { type: "Bữa Tối", name: "Cá hồi áp chảo sốt Teriyaki", calories: 360, protein: 34, carbs: 12, fat: 16 }
    ],
    fri: [
        { type: "Bữa Sáng", name: "Nước ép cần tây táo & Granola", calories: 280, protein: 10, carbs: 45, fat: 4 },
        { type: "Bữa Trưa", name: "Cơm gạo lứt xào ức gà & nấm", calories: 380, protein: 35, carbs: 42, fat: 6 },
        { type: "Bữa Tối", name: "Cá hồi Na Uy đút lò măng tây", calories: 380, protein: 32, carbs: 18, fat: 16 }
    ],
    sat: [
        { type: "Bữa Sáng", name: "Granola sữa chua Hy Lạp & việt quất", calories: 320, protein: 14, carbs: 42, fat: 8 },
        { type: "Bữa Trưa", name: "Bò lúc lắc rau củ sốt tiêu đen", calories: 420, protein: 36, carbs: 30, fat: 14 },
        { type: "Bữa Tối", name: "Tôm sú áp chảo tỏi ớt oliu", calories: 260, protein: 30, carbs: 8, fat: 7 }
    ],
    sun: [
        { type: "Bữa Sáng", name: "Fruit Yogurt Bowl hạt chia", calories: 260, protein: 10, carbs: 42, fat: 5 },
        { type: "Bữa Trưa", name: "Thăn bò áp chảo bơ tỏi & khoai lang", calories: 450, protein: 38, carbs: 40, fat: 12 },
        { type: "Bữa Tối", name: "Cá hồi sốt bơ chanh thảo mộc", calories: 360, protein: 34, carbs: 14, fat: 14 }
    ]
};

// Standard Gram Proportions for Recipes
const RECIPE_PROPORTIONS = {
    'cơm gạo lứt ức gà': [
        { name: 'Ức gà phi lê CP tươi', qty: '180g', note: 'Áp chảo không da, chín tới' },
        { name: 'Cơm gạo lứt ST25 nấu chín', qty: '150g', note: 'Dẻo mềm, giữ ấm' },
        { name: 'Bông cải xanh Đà Lạt', qty: '80g', note: 'Hấp giòn 4 phút' },
        { name: 'Cà rốt tỉa hoa', qty: '40g', note: 'Hấp chín' },
        { name: 'Dầu ô-liu & mè rang', qty: '5ml', note: 'Quét bóng mặt' },
        { name: 'Gia vị ít muối chuẩn Macro', qty: '2g', note: 'Tiêu sọ, muối hồng' }
    ],
    'ức gà': [
        { name: 'Ức gà phi lê CP tươi', qty: '200g', note: 'Áp chảo lửa vừa 8 phút' },
        { name: 'Xà lách Romaine & dưa leo', qty: '80g', note: 'Rửa sạch ngâm ozone' },
        { name: 'Dầu ô-liu Extra Virgin', qty: '5ml', note: 'Quét chảo' },
        { name: 'Lá hương thảo tươi (Rosemary)', qty: '2 nhánh', note: 'Tạo mùi thơm' }
    ],
    'bò': [
        { name: 'Thăn bò Úc tươi cắt miếng', qty: '160g', note: 'Áp chảo mức Medium' },
        { name: 'Cơm gạo lứt hoặc khoai lang', qty: '140g', note: 'Tinh bột chậm' },
        { name: 'Măng tây xanh hoặc ớt chuông', qty: '80g', note: 'Xào nhanh tỏi ô-liu' },
        { name: 'Sốt tiêu đen NutriBite', qty: '20ml', note: 'Để riêng hoặc rưới nhẹ' }
    ],
    'cá hồi': [
        { name: 'Cá hồi Na Uy tươi phi lê', qty: '160g', note: 'Áp chảo giòn da 6 phút' },
        { name: 'Măng tây & cà chua bi', qty: '100g', note: 'Nướng sơ muối biển' },
        { name: 'Bơ lạt Anchor & chanh vàng', qty: '10g', note: 'Làm sốt bơ chanh' },
        { name: 'Khoai lang mật nướng', qty: '80g', note: 'Ăn kèm' }
    ],
    'salad': [
        { name: 'Xà lách Romaine & bắp cải tím', qty: '120g', note: 'Rau sạch thủy canh' },
        { name: 'Thịt đạm (Ức gà / Tôm / Cá ngừ)', qty: '100g', note: 'Hấp hoặc áp chảo' },
        { name: 'Trứng gà ta luộc', qty: '1 quả (50g)', note: 'Lòng đào dẻo' },
        { name: 'Bơ sáp hoặc hạt hạnh nhân', qty: '30g', note: 'Chất béo tốt' },
        { name: 'Sốt EatClean (Chanh dây / Mè rang)', qty: '25ml', note: 'Đựng hũ riêng' }
    ],
    'sinh tố': [
        { name: 'Trái cây tươi (Bơ / Chuối / Dâu)', qty: '120g', note: 'Trái cây chín tự nhiên' },
        { name: 'Sữa chua Hy Lạp không đường', qty: '80g', note: 'Giàu probiotic' },
        { name: 'Sữa hạnh nhân nguyên chất', qty: '120ml', note: 'Không thêm đường' },
        { name: 'Hạt chia hữu cơ & mật ong hoa rừng', qty: '10g', note: 'Kèm theo' }
    ],
    'trứng': [
        { name: 'Trứng gà ta hữu cơ', qty: '2 quả (100g)', note: 'Ốp la lòng đào hoặc luộc' },
        { name: 'Bánh mì đen nguyên cám', qty: '2 lát (60g)', note: 'Nướng giòn nhẹ' },
        { name: 'Cà chua bi & dưa leo', qty: '50g', note: 'Tươi giòn' }
    ]
};

// ==========================================
// 1. LIVE CLOCK & SPA TABS
// ==========================================
function initLiveClock() {
    const clockEl = document.getElementById('kds-live-clock');
    function update() {
        const now = new Date();
        if (clockEl) {
            clockEl.innerText = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        }
    }
    update();
    setInterval(update, 1000);
}

function setupSPATabs() {
    document.querySelectorAll('.nav-links a').forEach(link => {
        link.addEventListener('click', (e) => {
            const tabId = e.currentTarget.getAttribute('data-tab');
            if (tabId) switchTab(tabId);
        });
    });
}

function switchTab(tabId) {
    document.querySelectorAll('.nav-links a').forEach(l => l.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    
    const targetLink = document.querySelector(`.nav-links a[data-tab="${tabId}"]`);
    const targetContent = document.getElementById('tab-' + tabId);
    
    if (targetLink) targetLink.classList.add('active');
    if (targetContent) targetContent.classList.add('active');

    const meta = {
        'orders': { title: 'Trạm Nấu Đơn Lẻ (Live KDS)', sub: 'Hệ thống điều phối chế biến món ăn dinh dưỡng & đóng gói hộp giao hàng' },
        'mealprep': { title: 'Lịch Nấu Gói Ăn (Meal Prep)', sub: 'Lộ trình chuẩn bị suất ăn định kỳ theo 3 ca giao trong ngày tại Đà Nẵng' },
        'inventory': { title: 'Kho Nguyên Liệu & Định Lượng', sub: 'Theo dõi lượng thịt tươi, rau củ hữu cơ, tinh bột chậm và cảnh báo nhập hàng' },
        'menu': { title: 'Quản Lý Thực Đơn & Công Thức', sub: 'Bật/Tắt trạng thái còn món để hệ thống tự động cập nhật lên ứng dụng khách hàng' },
        'settings': { title: 'Cài Đặt Trạm Bếp', sub: 'Quản lý thông tin bếp trưởng, cấu hình chuông báo KDS và bảo mật' }
    };

    const titleEl = document.getElementById('page-title');
    const subEl = document.getElementById('page-subtitle');
    if (titleEl && meta[tabId]) titleEl.innerText = meta[tabId].title;
    if (subEl && meta[tabId]) subEl.innerText = meta[tabId].sub;

    window.location.hash = tabId;

    if (tabId === 'mealprep') {
        renderMealPrep();
    } else if (tabId === 'inventory') {
        renderInventoryTable();
        renderPurchaseOrdersTable();
    } else if (tabId === 'menu') {
        renderKitchenMenu();
    } else if (tabId === 'settings') {
        loadKitchenSettings();
    }
}

// ==========================================
// 2. TAB 1: TRẠM NẤU ĐƠN LẺ (LIVE KDS)
// ==========================================
async function loadKitchenOrders(isSilent = false) {
    const container = document.getElementById('orders-container');
    if (!isSilent && container) {
        container.innerHTML = `
            <div style="grid-column: 1/-1; text-align:center; padding: 4rem; background:#fff; border-radius:20px; border:1px solid #E2E8F0; color:#888;">
                <h3 style="font-size:1.3rem; margin-bottom:0.5rem; color:#0F172A;">Đang tải danh sách phiếu bếp KDS...</h3>
                <p>Đồng bộ dữ liệu thời gian thực từ Bếp Central</p>
            </div>
        `;
    }

    try {
        const orders = await apiFetch('/Kitchen/orders');
        allKitchenOrders = Array.isArray(orders) ? orders : [];

        // Check if new orders arrived to play chime
        if (previousOrderCount !== null && allKitchenOrders.length > previousOrderCount) {
            playKitchenChime();
            if (typeof showToast === 'function') {
                showToast(`🔔 Có ${allKitchenOrders.length - previousOrderCount} đơn hàng mới cần chuẩn bị!`, 'warning');
            }
        }
        previousOrderCount = allKitchenOrders.length;

        updateKdsStats();
        renderBatchSummary();
        renderKitchenOrders();
    } catch(err) {
        console.error('Error fetching kitchen orders:', err);
        if (container) {
            container.innerHTML = `
                <div style="grid-column: 1/-1; text-align:center; padding: 3rem; background:#fff; border-radius:20px; border:1px solid #FECACA; color:#DC2626;">
                    <h3>Lỗi kết nối máy chủ Bếp KDS</h3>
                    <p style="margin-top:6px; color:#64748B;">Vui lòng kiểm tra lại đường truyền mạng hoặc đăng nhập lại.</p>
                </div>
            `;
        }
    }
}

function updateKdsStats() {
    let pendingCookingCount = 0;
    let readyCount = 0;

    allKitchenOrders.forEach(o => {
        const st = (o.orderStatus || '').toLowerCase();
        if (st === 'pending' || st === 'cooking' || st === 'preparing' || st === 'confirmed') {
            pendingCookingCount++;
        } else if (st === 'ready' || st === 'delivering' || st === 'completed') {
            readyCount++;
        }
    });

    const elPending = document.getElementById('stat-pending');
    const elReady = document.getElementById('stat-ready');
    if (elPending) elPending.innerText = pendingCookingCount;
    if (elReady) elReady.innerText = readyCount;

    // Badges on filter tabs
    const bAll = document.getElementById('badge-all');
    const bPending = document.getElementById('badge-pending');
    const bCooking = document.getElementById('badge-cooking');
    const bReady = document.getElementById('badge-ready');

    const countAll = allKitchenOrders.length;
    const countP = allKitchenOrders.filter(o => (o.orderStatus || '').toLowerCase() === 'pending' || (o.orderStatus || '').toLowerCase() === 'confirmed').length;
    const countC = allKitchenOrders.filter(o => (o.orderStatus || '').toLowerCase() === 'cooking' || (o.orderStatus || '').toLowerCase() === 'preparing').length;
    const countR = allKitchenOrders.filter(o => (o.orderStatus || '').toLowerCase() === 'ready').length;

    if (bAll) bAll.innerText = countAll;
    if (bPending) bPending.innerText = countP;
    if (bCooking) bCooking.innerText = countC;
    if (bReady) bReady.innerText = countR;
}

function renderBatchSummary() {
    const chipsContainer = document.getElementById('batch-chips-container');
    if (!chipsContainer) return;

    // Tích luỹ số lượng từng món trong các đơn Pending hoặc Cooking
    const dishCounts = {};
    let totalItems = 0;

    allKitchenOrders.forEach(o => {
        const st = (o.orderStatus || '').toLowerCase();
        if (st === 'pending' || st === 'cooking' || st === 'preparing' || st === 'confirmed') {
            (o.details || []).forEach(d => {
                const name = d.name || 'Món ăn';
                const qty = d.quantity || 1;
                dishCounts[name] = (dishCounts[name] || 0) + qty;
                totalItems += qty;
            });
        }
    });

    const dishKeys = Object.keys(dishCounts);
    if (dishKeys.length === 0) {
        chipsContainer.innerHTML = `<span class="batch-chip">✨ Bếp đang trống món, sẵn sàng nhận đơn mới!</span>`;
        return;
    }

    chipsContainer.innerHTML = dishKeys.map(dishName => `
        <span class="batch-chip" title="${dishName}">
            <span>🥘</span>
            <span>${escapeHtml(dishName)}</span>
            <strong>x${dishCounts[dishName]}</strong>
        </span>
    `).join('') + `<span class="batch-chip" style="background:#10B981; color:#fff; border-color:#10B981;">Tổng: ${totalItems} phần</span>`;
}

function setKdsFilter(filterKey) {
    currentKdsFilter = filterKey;
    document.querySelectorAll('#kds-filter-tabs .filter-tab').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-filter') === filterKey);
    });
    renderKitchenOrders();
}

function renderKitchenOrders() {
    const container = document.getElementById('orders-container');
    if (!container) return;

    let orders = [...allKitchenOrders];

    if (currentKdsFilter === 'pending') {
        orders = orders.filter(o => {
            const st = (o.orderStatus || '').toLowerCase();
            return st === 'pending' || st === 'confirmed';
        });
    } else if (currentKdsFilter === 'cooking') {
        orders = orders.filter(o => {
            const st = (o.orderStatus || '').toLowerCase();
            return st === 'cooking' || st === 'preparing';
        });
    } else if (currentKdsFilter === 'ready') {
        orders = orders.filter(o => (o.orderStatus || '').toLowerCase() === 'ready');
    }

    if (orders.length === 0) {
        container.innerHTML = `
            <div style="grid-column: 1/-1; text-align:center; padding: 4rem; background:#fff; border-radius:20px; border:1px solid #E2E8F0; color:#64748B;">
                <span style="font-size:3rem; display:block; margin-bottom:1rem;">🍳</span>
                <h3 style="font-size:1.3rem; margin-bottom:0.5rem; color:#0F172A;">Không có phiếu bếp nào trong mục này</h3>
                <p>Mọi đơn hàng đã được chế biến và điều phối xong xuôi.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = orders.map(o => {
        const st = (o.orderStatus || '').toLowerCase();
        const isCooking = st === 'cooking' || st === 'preparing';
        const isReady = st === 'ready';
        const isPending = st === 'pending' || st === 'confirmed';

        // Tính thời gian chờ (phút) & Cảnh báo trễ đơn theo cấu hình
        const orderTime = new Date(o.createdAt || o.orderDate || Date.now());
        const diffMs = Date.now() - orderTime.getTime();
        const diffMins = Math.max(0, Math.floor(diffMs / 60000));
        const kSettings = getKitchenSettings();
        const delayThreshold = parseInt(kSettings.delayThreshold || 15, 10);
        const urgentVisual = kSettings.urgentVisual !== false;
        const isUrgent = diffMins >= delayThreshold && !isReady && urgentVisual;

        // Phân loại đơn hàng & Shipper
        const isDelivery = o.orderType === 'Delivery' || !o.orderType;
        const isDineIn = o.orderType === 'DineIn';
        const isTakeaway = o.orderType === 'Takeaway';

        let typeBadgeHtml = '';
        if (isDelivery) {
            typeBadgeHtml = `
                <span class="ticket-type-badge type-delivery">
                    🛵 Giao hàng ${o.shipperName ? `• <strong style="color:#0F172A;">${escapeHtml(o.shipperName)}</strong>` : '• <em style="color:#64748B;">Chờ tài xế</em>'}
                </span>
            `;
        } else if (isDineIn) {
            const tableMatch = (o.note || '').match(/\[BÀN\s+([^\]]+)\]/i) || (o.note || '').match(/(Bàn\s+\d+)/i);
            const tableLabel = tableMatch ? tableMatch[1] : 'Tại bàn';
            typeBadgeHtml = `<span class="ticket-type-badge type-dinein">🍽️ Ăn tại quán • ${escapeHtml(tableLabel)}</span>`;
        } else {
            typeBadgeHtml = `<span class="ticket-type-badge type-takeaway">🛍️ Mang về tại quầy</span>`;
        }

        // Ghi chú của khách
        const cleanNote = cleanKitchenNote(o.note);

        // Checklist món ăn
        const itemsHtml = (o.details || []).map((d, itemIdx) => {
            const chkKey = `kds_chk_${o.id}_${d.foodId || itemIdx}`;
            const isChecked = localStorage.getItem(chkKey) === 'true';
            const calText = d.calories ? `🔥 ${d.calories} Kcal • P: ${d.protein}g | C: ${d.carbs}g | F: ${d.fat}g` : '🔥 Khẩu phần tiêu chuẩn EatClean';

            return `
                <li class="kds-item-card ${isChecked ? 'item-checked' : ''}" id="kds-row-${o.id}-${itemIdx}">
                    <input type="checkbox" class="kds-checkbox" ${isChecked ? 'checked' : ''} onchange="toggleItemChecked(${o.id}, ${itemIdx}, this.checked)" title="Đánh dấu đã hoàn thành món này">
                    <div class="kds-item-body">
                        <div class="kds-item-top">
                            <span class="kds-dish-name">${escapeHtml(d.name || 'Món ăn')}</span>
                            <span class="kds-dish-qty">x${d.quantity || 1}</span>
                        </div>
                        <div class="kds-dish-macro">${calText}</div>
                        <button type="button" class="btn-view-recipe" onclick="openRecipeModal('${escapeHtml(d.name)}', ${d.calories || 350}, ${d.protein || 30}, ${d.carbs || 40}, ${d.fat || 8}, '${escapeHtml(d.ingredients || '')}')">
                            📖 Xem định lượng gram
                        </button>
                    </div>
                </li>
            `;
        }).join('');

        // Action Buttons ở đáy thẻ
        let footerHtml = '';
        if (isPending) {
            footerHtml = `
                <button class="btn-kds-action btn-action-cook" onclick="updateOrderStatus(${o.id}, 'Cooking')">
                    🔥 Bắt đầu chế biến ngay
                </button>
            `;
        } else if (isCooking) {
            footerHtml = `
                <button class="btn-kds-action btn-action-ready" onclick="updateOrderStatus(${o.id}, 'Ready')">
                    🔔 Hoàn tất & Đóng gói (Báo Shipper lấy)
                </button>
                <button class="btn-action-print" onclick="openMacroLabelModal(${o.id})" title="In nhãn dán dán lên nắp hộp cơm">
                    🖨️ In tem
                </button>
            `;
        } else if (isReady) {
            footerHtml = `
                <div style="display:flex; width:100%; gap:8px;">
                    <div class="kds-state-banner banner-ready" style="flex:1;">
                        ✓ Đã sẵn sàng tại quầy chờ giao
                    </div>
                    <button class="btn-action-print" onclick="openMacroLabelModal(${o.id})" title="In lại nhãn dán dán hộp">
                        🖨️ In lại tem
                    </button>
                </div>
            `;
        }

        const ticketClass = isUrgent ? 'ticket-urgent' : (isReady ? 'ticket-ready' : (isCooking ? 'ticket-cooking' : 'ticket-pending'));

        return `
            <div class="kds-ticket ${ticketClass}" id="kds-ticket-${o.id}">
                <div class="ticket-header">
                    <div>
                        <div class="ticket-code">#DH${String(o.id).padStart(5, '0')}</div>
                        <div style="font-size:0.86rem; color:#475569; margin-top:2px;">
                            👤 <strong>${escapeHtml(o.customerName || 'Khách Hàng')}</strong>
                        </div>
                    </div>
                    <div class="ticket-timer ${isUrgent ? 'timer-urgent' : 'timer-normal'}">
                        <span>⏱️</span>
                        <span>${diffMins} phút trước</span>
                    </div>
                </div>

                <div class="ticket-meta-bar">
                    ${typeBadgeHtml}
                    <span style="font-weight:700; font-size:0.78rem; padding:3px 8px; border-radius:999px; ${o.paymentStatus === 'Paid' ? 'background:#DCFCE7;color:#166534;' : 'background:#FEF3C7;color:#92400E;'}">
                        ${o.paymentStatus === 'Unpaid' || o.paymentMethod === 'Unpaid'
                            ? '⏳ Chưa thanh toán (Thanh toán sau tại quầy)'
                            : ((o.paymentMethod === 'Cash' || (o.paymentMethod || '').toLowerCase().includes('tiền mặt'))
                                ? '💵 Tiền mặt'
                                : (o.paymentStatus === 'Paid' ? '🏦 Chuyển khoản QR' : '⏳ Chưa thanh toán'))}
                    </span>
                    <span style="font-weight:700; color:#64748B; font-size:0.8rem;">
                        ${(o.details || []).length} món
                    </span>
                </div>

                ${cleanNote ? `
                    <div class="kds-note-box">
                        <span style="font-size:1.1rem; line-height:1;">⚠️</span>
                        <div>
                            <strong>Ghi chú bếp / Dị ứng:</strong><br>
                            <span>${escapeHtml(cleanNote)}</span>
                        </div>
                    </div>
                ` : ''}

                <ul class="kds-items-list">
                    ${itemsHtml}
                </ul>

                <div class="kds-ticket-footer">
                    ${footerHtml}
                </div>
            </div>
        `;
    }).join('');
}

function cleanKitchenNote(rawNote) {
    if (!rawNote) return '';
    let cleaned = rawNote.replace(/\[GIAO HÀNG:[^\]]*\]/gi, '').trim();
    cleaned = cleaned.replace(/\[TỰ ĐẾN LẤY:[^\]]*\]/gi, '').trim();
    cleaned = cleaned.replace(/\[GÓI ĂN:[^\]]*\]/gi, '').trim();
    cleaned = cleaned.replace(/^(Ghi chú|Dặn bếp)\s*:\s*/i, '').trim();
    return cleaned;
}

function toggleItemChecked(orderId, itemIdx, isChecked) {
    const chkKey = `kds_chk_${orderId}_${itemIdx}`;
    localStorage.setItem(chkKey, isChecked ? 'true' : 'false');
    const rowEl = document.getElementById(`kds-row-${orderId}-${itemIdx}`);
    if (rowEl) {
        rowEl.classList.toggle('item-checked', isChecked);
    }
}

async function updateOrderStatus(id, newStatus) {
    try {
        await apiFetch(`/Kitchen/orders/${id}/status`, 'PUT', newStatus);

        const statusLabels = {
            'Cooking': '🔥 Đang chế biến trên bếp',
            'Ready': '🔔 Đã đóng gói hoàn tất & Báo Shipper đến nhận'
        };

        if (typeof showToast === 'function') {
            showToast(`✓ Đơn #DH${String(id).padStart(5, '0')}: ${statusLabels[newStatus] || newStatus}!`, 'success');
        }

        // Nếu bếp vừa hoàn tất món Ready, tự động gợi ý in tem dán hộp
        if (newStatus === 'Ready') {
            openMacroLabelModal(id);
        }

        await loadKitchenOrders(true);
    } catch(err) {
        showKitchenToast('Lỗi cập nhật: ' + (err?.message || 'Vui lòng thử lại.'), 'error');
    }
}

// ==========================================
// 3. TAB 2: LỊCH NẤU GÓI ĂN (MEAL PREP)
// ==========================================
async function loadMealPrep() {
    try {
        const subs = await apiFetch('/Kitchen/subscriptions');
        allMealSubscriptions = Array.isArray(subs) ? subs : [];
    } catch(err) {
        allMealSubscriptions = [];
    }

    // Nếu chưa có gói ăn từ API, nạp dữ liệu gói thực tế của khách hàng Nguyễn Quang Nhật
    if (allMealSubscriptions.length === 0) {
        allMealSubscriptions = [{
            id: 30,
            customerName: 'Nguyễn Quang Nhật',
            phone: '0705956765',
            note: '[GÓI ĂN: Sống Xanh & Detox Thuần Chay (7 ngày) | Từ 08/11/2026 đến 14/11/2026 | Sáng: 07:30 - 08:30 | Trưa: 11:00 - 12:00 | Tối: 17:30 - 18:30 | Người nhận: Nguyễn Quang Nhật (0705956765) | ĐC: 814 Trần Cao Vân, P. Chính Gián, Q. Thanh Khê, TP. Đà Nẵng | PT: Chuyển khoản QR]',
            totalAmount: 1650000
        }];
    }

    updateMealPrepStats();
    renderMealPrep();
}

function updateMealPrepStats() {
    let morningCount = 0, lunchCount = 0, dinnerCount = 0;

    allMealSubscriptions.forEach(sub => {
        const note = sub.note || '';
        if (!note.includes('Sáng: Không')) morningCount++;
        if (!note.includes('Trưa: Không')) lunchCount++;
        if (!note.includes('Tối: Không')) dinnerCount++;
    });

    const elM = document.getElementById('mealprep-morning-count');
    const elL = document.getElementById('mealprep-lunch-count');
    const elD = document.getElementById('mealprep-dinner-count');
    if (elM) elM.innerText = `${morningCount} suất`;
    if (elL) elL.innerText = `${lunchCount} suất`;
    if (elD) elD.innerText = `${dinnerCount} suất`;

    // Cập nhật thẻ KPI 2
    const totalTodaySuat = morningCount + lunchCount + dinnerCount;
    const elKpiMealPrep = document.getElementById('stat-mealprep');
    if (elKpiMealPrep) elKpiMealPrep.innerText = totalTodaySuat;
}

function filterMealPrepShift(shiftKey) {
    currentPrepShiftFilter = shiftKey;
    document.querySelectorAll('.mealprep-shift-card').forEach(c => {
        c.classList.remove('active');
    });

    if (shiftKey === 'morning') document.querySelectorAll('.mealprep-shift-card')[0]?.classList.add('active');
    if (shiftKey === 'lunch') document.querySelectorAll('.mealprep-shift-card')[1]?.classList.add('active');
    if (shiftKey === 'dinner') document.querySelectorAll('.mealprep-shift-card')[2]?.classList.add('active');

    const selectEl = document.getElementById('mealprep-shift-select');
    if (selectEl) selectEl.value = shiftKey;

    renderMealPrep();
}

function renderMealPrep() {
    const container = document.getElementById('mealprep-container');
    if (!container) return;

    const prepCards = [];
    const todayMeals = NUTRITION_PLAN_MEALS['mon']; // Khẩu phần ca hôm nay

    allMealSubscriptions.forEach(sub => {
        const note = sub.note || '';
        const planMatch = note.match(/\[GÓI ĂN:\s*([^\|\]]+)/i);
        const planName = planMatch ? planMatch[1].trim() : 'Gói Ăn Dinh Dưỡng Khoa Học (7 ngày)';
        const addrMatch = note.match(/ĐC:\s*([^\|\]]+)/i);
        const addr = addrMatch ? addrMatch[1].trim() : '814 Trần Cao Vân, Đà Nẵng';

        const shifts = [
            { key: 'morning', label: '🌅 Ca Sáng', deadline: 'Trước 06:00', pickup: '07:30 - 08:30', meal: todayMeals[0] },
            { key: 'lunch', label: '☀️ Ca Trưa', deadline: 'Trước 10:30', pickup: '11:00 - 12:00', meal: todayMeals[1] },
            { key: 'dinner', label: '🌙 Ca Tối', deadline: 'Trước 17:00', pickup: '17:30 - 18:30', meal: todayMeals[2] }
        ];

        shifts.forEach(s => {
            if (currentPrepShiftFilter !== 'all' && currentPrepShiftFilter !== s.key) return;

            const chkKey = `kitchen_prep_done_${sub.id}_${s.key}`;
            const isDone = localStorage.getItem(chkKey);

            prepCards.push(`
                <div class="prep-card ${isDone ? 'prep-done' : ''}" id="prep-card-${sub.id}-${s.key}">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:1px solid #F1F5F9; padding-bottom:10px;">
                        <div>
                            <span style="font-size:0.8rem; font-weight:800; background:#F1F5F9; color:#475569; padding:3px 8px; border-radius:6px;">
                                ${s.label} • Hạn bếp: ${s.deadline}
                            </span>
                            <h4 style="font-size:1.05rem; font-weight:900; color:#0F172A; margin-top:4px;">#SUB-${String(sub.id).padStart(5, '0')} • ${escapeHtml(planName)}</h4>
                        </div>
                        <span style="font-size:0.82rem; font-weight:700; color:${isDone ? '#047857' : '#D97706'}; background:${isDone ? '#ECFDF5' : '#FFFBEB'}; padding:4px 10px; border-radius:999px;">
                            ${isDone ? `✓ Đã xong (${isDone})` : '⏳ Cần chuẩn bị'}
                        </span>
                    </div>

                    <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:12px; padding:10px 12px; font-size:0.86rem;">
                        <div style="font-weight:700; color:#0F172A; margin-bottom:2px;">
                            👤 ${escapeHtml(sub.customerName || 'Khách Hàng')} • 📞 ${escapeHtml(sub.phone || '')}
                        </div>
                        <div style="color:#64748B; font-size:0.82rem;">
                            📍 ${escapeHtml(addr)} • Khung Shipper lấy: <strong>${s.pickup}</strong>
                        </div>
                    </div>

                    <div style="background:#FAF5FF; border:1px dashed #E9D5FF; border-radius:12px; padding:12px; display:flex; justify-content:space-between; align-items:center;">
                        <div>
                            <div style="font-size:0.75rem; font-weight:800; color:#9333EA; text-transform:uppercase;">Thực Đơn Ca Hôm Nay</div>
                            <strong style="font-size:0.96rem; color:#581C87;">${escapeHtml(s.meal.name)}</strong>
                            <div style="font-size:0.78rem; color:#7E22CE; margin-top:2px;">🔥 ${s.meal.calories} Kcal • P: ${s.meal.protein}g | C: ${s.meal.carbs}g | F: ${s.meal.fat}g</div>
                        </div>
                        <button class="btn-view-recipe" onclick="openRecipeModal('${escapeHtml(s.meal.name)}', ${s.meal.calories}, ${s.meal.protein}, ${s.meal.carbs}, ${s.meal.fat}, 'Thực đơn lộ trình EatClean chuẩn')">
                            📖 Công thức
                        </button>
                    </div>

                    <div style="display:flex; gap:8px; margin-top:auto;">
                        <button class="btn-kds-action btn-action-ready" style="padding:10px;" onclick="toggleMealPrepDone(${sub.id}, '${s.key}')">
                            ${isDone ? '↩ Đánh dấu làm lại' : '✅ Đã đóng hộp & Dán tem'}
                        </button>
                    </div>
                </div>
            `);
        });
    });

    if (prepCards.length === 0) {
        container.innerHTML = `
            <div style="grid-column: 1/-1; text-align:center; padding: 4rem; background:#fff; border-radius:20px; border:1px solid #E2E8F0; color:#64748B;">
                <span style="font-size:3rem; display:block; margin-bottom:1rem;">🍱</span>
                <h3 style="font-size:1.3rem; margin-bottom:0.5rem; color:#0F172A;">Không có suất ăn nào trong ca này</h3>
                <p>Khách hàng có thể đăng ký nhận các ca tiếp theo trong ngày.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = prepCards.join('');
}

function toggleMealPrepDone(subId, shiftKey) {
    const chkKey = `kitchen_prep_done_${subId}_${shiftKey}`;
    const current = localStorage.getItem(chkKey);

    if (current) {
        localStorage.removeItem(chkKey);
        if (typeof showToast === 'function') showToast('Đã chuyển suất ăn về trạng thái cần chuẩn bị.', 'info');
    } else {
        const timeNow = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        localStorage.setItem(chkKey, timeNow);
        if (typeof showToast === 'function') showToast(`✓ Đã đóng hộp & dán tem hoàn tất suất ăn (${timeNow})!`, 'success');
    }

    renderMealPrep();
}

// ==========================================
// 4. TAB 3: KHO NGUYÊN LIỆU (INVENTORY) & ĐẶT HÀNG (PO)
// ==========================================
const DEFAULT_INVENTORY = [
    { id: 1, name: 'Ức gà phi lê CP tươi', category: 'meat', categoryName: '🥩 Đạm sạch', qty: 14.5, unit: 'Kg', min: 10.0, batch: 'CP-0711', expiry: '09/11/2026', supplier: 'CP Group Việt Nam' },
    { id: 2, name: 'Thăn bò Úc tươi nhập khẩu', category: 'meat', categoryName: '🥩 Đạm sạch', qty: 7.2, unit: 'Kg', min: 8.0, batch: 'AUS-0611', expiry: '10/11/2026', supplier: 'Vissan Meat Đà Nẵng' },
    { id: 3, name: 'Cá hồi Na Uy tươi phi lê', category: 'meat', categoryName: '🥩 Đạm sạch', qty: 2.8, unit: 'Kg', min: 6.0, batch: 'NOR-0711', expiry: '08/11/2026', supplier: 'Mega Market Đà Nẵng' },
    { id: 4, name: 'Tôm sú tươi bóc nõn', category: 'meat', categoryName: '🥩 Đạm sạch', qty: 12.0, unit: 'Kg', min: 8.0, batch: 'TOM-0711', expiry: '09/11/2026', supplier: 'Hải Sản Sạch Đà Nẵng' },
    { id: 5, name: 'Trứng gà ta hữu cơ (Việt GAP)', category: 'meat', categoryName: '🥩 Đạm sạch', qty: 35, unit: 'Quả', min: 50, batch: 'TR-0411', expiry: '16/11/2026', supplier: 'CP Group Việt Nam' },
    { id: 6, name: 'Đậu phụ mơ hữu cơ non', category: 'meat', categoryName: '🥩 Đạm sạch', qty: 18, unit: 'Hộp', min: 12, batch: 'DP-0611', expiry: '10/11/2026', supplier: 'Organic Tofu Farm' },
    { id: 7, name: 'Gạo lứt huyết rồng & ST25', category: 'carb', categoryName: '🌾 Tinh bột tốt', qty: 42.0, unit: 'Kg', min: 20.0, batch: 'GL-1026', expiry: '20/12/2026', supplier: 'Gạo Sạch ST25 An Giang' },
    { id: 8, name: 'Khoai lang mật Nhật Bản', category: 'carb', categoryName: '🌾 Tinh bột tốt', qty: 8.5, unit: 'Kg', min: 10.0, batch: 'KL-0311', expiry: '22/11/2026', supplier: 'HTX Rau sạch Đà Lạt GAP' },
    { id: 9, name: 'Yến mạch Rolled Oats nguyên hạt', category: 'carb', categoryName: '🌾 Tinh bột tốt', qty: 18.5, unit: 'Kg', min: 15.0, batch: 'YM-0926', expiry: '05/01/2027', supplier: 'Mega Market Đà Nẵng' },
    { id: 10, name: 'Hạt Quinoa hữu cơ 3 màu', category: 'carb', categoryName: '🌾 Tinh bột tốt', qty: 14.0, unit: 'Kg', min: 10.0, batch: 'QN-0826', expiry: '15/02/2027', supplier: 'Bio Organic Import' },
    { id: 11, name: 'Bông cải xanh Baby Đà Lạt', category: 'veg', categoryName: '🥦 Rau củ sạch', qty: 3.2, unit: 'Kg', min: 8.0, batch: 'BC-0711', expiry: '09/11/2026', supplier: 'HTX Rau sạch Đà Lạt GAP' },
    { id: 12, name: 'Quả bơ sáp Hass Đắk Lắk', category: 'veg', categoryName: '🥦 Rau củ sạch', qty: 6.0, unit: 'Kg', min: 8.0, batch: 'BO-0511', expiry: '11/11/2026', supplier: 'Trang Trại Bơ Đắk Lắk' },
    { id: 13, name: 'Măng tây tươi xanh loại 1', category: 'veg', categoryName: '🥦 Rau củ sạch', qty: 4.5, unit: 'Kg', min: 5.0, batch: 'MT-0611', expiry: '10/11/2026', supplier: 'HTX Rau sạch Đà Lạt GAP' },
    { id: 14, name: 'Sốt mè rang NutriBite EatClean', category: 'sauce', categoryName: '🫒 Sốt & Hạt', qty: 15, unit: 'Chai', min: 10, batch: 'SMR-1126', expiry: '06/12/2026', supplier: 'Xưởng Sốt NutriBite' },
    { id: 15, name: 'Dầu ô-liu Extra Virgin hữu cơ', category: 'sauce', categoryName: '🫒 Sốt & Hạt', qty: 9.0, unit: 'Lít', min: 5.0, batch: 'OLI-0526', expiry: '05/05/2027', supplier: 'Borges Spain' },
    { id: 16, name: 'Hạt điều & Hạt Macca sấy mộc', category: 'sauce', categoryName: '🫒 Sốt & Hạt', qty: 7.0, unit: 'Kg', min: 5.0, batch: 'HD-0926', expiry: '04/02/2027', supplier: 'NutriNuts Gia Lai' }
];

const DEFAULT_PURCHASE_ORDERS = [
    { id: 'PO-0711-01', code: '#PO-KTC-0711-01', ingredientName: 'Cá hồi Na Uy tươi phi lê', qty: 10.0, unit: 'Kg', supplier: 'Mega Market Đà Nẵng', deadline: 'Trước 07:00 sáng mai', status: 'shipping', createdAt: '07/11/2026 09:30' },
    { id: 'PO-0711-02', code: '#PO-KTC-0711-02', ingredientName: 'Bông cải xanh Baby Đà Lạt', qty: 15.0, unit: 'Kg', supplier: 'HTX Rau sạch Đà Lạt GAP', deadline: 'Trước 06:30 sáng mai', status: 'shipping', createdAt: '07/11/2026 10:15' },
    { id: 'PO-0611-01', code: '#PO-KTC-0611-01', ingredientName: 'Ức gà phi lê CP tươi', qty: 30.0, unit: 'Kg', supplier: 'CP Group Việt Nam', deadline: 'Đã nhận lúc 06:15 07/11', status: 'completed', createdAt: '06/11/2026 16:45' }
];

let currentInventory = [];
let currentPurchaseOrders = [];
let inventoryCategory = 'all';
let inventorySearchTerm = '';

function initInventoryData() {
    try {
        const saved = localStorage.getItem('nutribite_kitchen_inventory');
        currentInventory = saved ? JSON.parse(saved) : DEFAULT_INVENTORY;
    } catch(e) {
        currentInventory = DEFAULT_INVENTORY;
    }

    try {
        const savedPo = localStorage.getItem('nutribite_kitchen_po_list');
        currentPurchaseOrders = savedPo ? JSON.parse(savedPo) : DEFAULT_PURCHASE_ORDERS;
    } catch(e) {
        currentPurchaseOrders = DEFAULT_PURCHASE_ORDERS;
    }

    updateInventoryKpi();
}

function saveInventoryData() {
    localStorage.setItem('nutribite_kitchen_inventory', JSON.stringify(currentInventory));
    updateInventoryKpi();
}

function savePurchaseOrders() {
    localStorage.setItem('nutribite_kitchen_po_list', JSON.stringify(currentPurchaseOrders));
}

function updateInventoryKpi() {
    const lowCount = currentInventory.filter(item => item.qty <= item.min).length;
    const elKpi = document.getElementById('stat-low-stock');
    if (elKpi) elKpi.innerText = lowCount;

    const elInvAll = document.getElementById('inv-count-all');
    if (elInvAll) elInvAll.innerText = currentInventory.length;

    const elInvLow = document.getElementById('inv-count-low');
    if (elInvLow) elInvLow.innerText = lowCount;
}

function setInventoryCategory(cat) {
    inventoryCategory = cat;
    document.querySelectorAll('#inventory-filter-pills .filter-pill').forEach(btn => {
        if (btn.getAttribute('data-cat') === cat) btn.classList.add('active');
        else if (btn.getAttribute('data-cat')) btn.classList.remove('active');
    });
    renderInventoryTable();
}

function filterInventory() {
    const input = document.getElementById('inventory-search-input');
    inventorySearchTerm = input ? input.value.trim().toLowerCase() : '';
    renderInventoryTable();
}

function toggleLowStockOnly() {
    showLowStockOnly = !showLowStockOnly;
    const btn = document.getElementById('filter-low-stock-btn');
    if (btn) {
        btn.classList.toggle('active', showLowStockOnly);
    }
    renderInventoryTable();
}

function renderInventoryTable() {
    const tbody = document.getElementById('inventory-tbody');
    if (!tbody) return;

    let items = currentInventory;

    // Filter by Category
    if (inventoryCategory !== 'all') {
        items = items.filter(i => i.category === inventoryCategory);
    }

    // Filter by Low stock
    if (showLowStockOnly) {
        items = items.filter(i => i.qty <= i.min);
    }

    // Filter by Search term
    if (inventorySearchTerm) {
        items = items.filter(i => 
            (i.name && i.name.toLowerCase().includes(inventorySearchTerm)) ||
            (i.batch && i.batch.toLowerCase().includes(inventorySearchTerm)) ||
            (i.categoryName && i.categoryName.toLowerCase().includes(inventorySearchTerm)) ||
            (i.supplier && i.supplier.toLowerCase().includes(inventorySearchTerm))
        );
    }

    if (items.length === 0) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:3rem; color:#64748B;">Không tìm thấy nguyên liệu nào phù hợp với bộ lọc hiện tại.</td></tr>`;
        return;
    }

    tbody.innerHTML = items.map((item) => {
        const idx = currentInventory.findIndex(i => i.name === item.name);
        const isOut = item.qty <= 0;
        const isUrgent = item.qty <= item.min * 0.5;
        const isLow = !isOut && item.qty <= item.min;

        let tagClass = 'stock-good';
        let tagText = '🟢 Đủ dùng';
        if (isOut) {
            tagClass = 'stock-out';
            tagText = '🔴 Hết sạch';
        } else if (isUrgent) {
            tagClass = 'stock-out';
            tagText = '🔴 Cần nhập gấp';
        } else if (isLow) {
            tagClass = 'stock-low';
            tagText = '🟡 Sắp hết';
        }

        return `
            <tr>
                <td>
                    <div style="font-weight:850; color:#0F172A; font-size:0.95rem;">${escapeHtml(item.name)}</div>
                    <div style="font-size:0.78rem; color:#64748B; margin-top:2px;">
                        Lô: <strong>${escapeHtml(item.batch || 'CP-0711')}</strong> • NCC: ${escapeHtml(item.supplier || 'Đối tác NutriBite')}
                    </div>
                </td>
                <td>
                    <span style="background:#F1F5F9; color:#334155; padding:3px 10px; border-radius:999px; font-size:0.8rem; font-weight:700;">
                        ${escapeHtml(item.categoryName || item.category)}
                    </span>
                </td>
                <td>
                    <strong style="font-size:1.18rem; color:${isLow || isOut ? '#EF4444' : '#0F172A'}; font-weight:900;">
                        ${Number(item.qty).toLocaleString('vi-VN')}
                    </strong>
                </td>
                <td style="color:#64748B; font-weight:750;">${escapeHtml(item.unit)}</td>
                <td style="color:#64748B; font-size:0.88rem;">≥ ${Number(item.min).toLocaleString('vi-VN')} ${escapeHtml(item.unit)}</td>
                <td>
                    <div style="font-size:0.84rem; font-weight:700; color:#0F172A;">${escapeHtml(item.expiry || 'HSD 3 ngày')}</div>
                </td>
                <td>
                    <span class="stock-tag ${tagClass}">${tagText}</span>
                </td>
                <td style="text-align:center;">
                    <div class="qty-controls" style="justify-content:center;">
                        <button type="button" class="btn-qty-adj" onclick="adjustInventoryQty(${idx}, -0.5)" title="Giảm 0.5">-0.5</button>
                        <button type="button" class="btn-qty-adj" onclick="adjustInventoryQty(${idx}, -1)" title="Giảm 1">-1</button>
                        <button type="button" class="btn-qty-adj" onclick="adjustInventoryQty(${idx}, 1)" title="Tăng 1" style="color:#047857; font-weight:900;">+1</button>
                        <button type="button" class="btn-qty-adj" onclick="adjustInventoryQty(${idx}, 5)" title="Tăng 5" style="width:auto; padding:0 6px; color:#047857;">+5</button>
                    </div>
                </td>
                <td style="text-align:right;">
                    <button type="button" class="btn-refresh-kds" style="background:#0F172A; padding:6px 12px; font-size:0.78rem;" onclick="openCreatePoModal('${escapeHtml(item.name)}', '${escapeHtml(item.unit)}', ${item.min}, ${item.qty})">
                        📦 Đặt hàng
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

function adjustInventoryQty(idx, delta) {
    if (!currentInventory[idx]) return;
    currentInventory[idx].qty = Math.max(0, Math.round((currentInventory[idx].qty + delta) * 10) / 10);
    saveInventoryData();
    renderInventoryTable();
    if (typeof showToast === 'function') {
        showToast(`Đã cập nhật: ${currentInventory[idx].name} -> ${currentInventory[idx].qty} ${currentInventory[idx].unit}`, 'info');
    }
}

// ------------------------------------------
// PO (PURCHASE ORDER) FUNCTIONS
// ------------------------------------------
function renderPurchaseOrdersTable() {
    const tbody = document.getElementById('po-tbody');
    if (!tbody) return;

    if (currentPurchaseOrders.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:2rem; color:#64748B;">Chưa có phiếu yêu cầu nhập hàng nào.</td></tr>`;
        return;
    }

    tbody.innerHTML = currentPurchaseOrders.map((po) => {
        const isShipping = po.status === 'shipping';
        const stBadge = isShipping 
            ? `<span class="stock-tag stock-low">🟡 Đang giao hàng</span>` 
            : `<span class="stock-tag stock-good">🟢 Đã nhập kho</span>`;

        const actionBtn = isShipping
            ? `<button type="button" class="btn-refresh-kds" style="background:#10B981; padding:5px 12px; font-size:0.78rem;" onclick="confirmPoReceived('${po.id}')">✅ Nhận hàng</button>`
            : `<span style="font-size:0.78rem; color:#64748B; font-weight:700;">✓ Hoàn tất</span>`;

        return `
            <tr>
                <td><strong>${escapeHtml(po.code)}</strong></td>
                <td><strong style="color:#0F172A;">${escapeHtml(po.ingredientName)}</strong></td>
                <td><strong style="color:#047857; font-size:1.05rem;">+${po.qty} ${escapeHtml(po.unit)}</strong></td>
                <td style="color:#475569; font-size:0.84rem;">${escapeHtml(po.supplier)}</td>
                <td style="color:#64748B; font-size:0.84rem;">${escapeHtml(po.deadline)}</td>
                <td>${stBadge}</td>
                <td style="text-align:right;">${actionBtn}</td>
            </tr>
        `;
    }).join('');
}

function openCreatePoModal(ingName = '', unit = '', min = 10, current = 0) {
    const modal = document.getElementById('create-po-modal');
    if (!modal) return;

    const select = document.getElementById('po_ingredient_select');
    if (select) {
        select.innerHTML = currentInventory.map(item => `
            <option value="${escapeHtml(item.name)}" data-unit="${escapeHtml(item.unit)}" data-min="${item.min}" data-qty="${item.qty}">
                ${escapeHtml(item.name)} (Hiện có: ${item.qty} ${item.unit} • Định mức: ${item.min} ${item.unit})
            </option>
        `).join('');

        if (ingName) {
            select.value = ingName;
        }
    }

    onPoIngredientChange(select ? select.value : '');
    modal.style.display = 'flex';
}

function closeCreatePoModal() {
    const modal = document.getElementById('create-po-modal');
    if (modal) modal.style.display = 'none';
}

function onPoIngredientChange(ingName) {
    const item = currentInventory.find(i => i.name === ingName);
    const unitEl = document.getElementById('po_unit');
    const qtyEl = document.getElementById('po_qty');

    if (item) {
        if (unitEl) unitEl.value = item.unit;
        if (qtyEl) {
            const suggested = Math.max(5, Math.round(((item.min * 2) - item.qty) * 10) / 10);
            qtyEl.value = suggested > 0 ? suggested : 10;
        }
    }
}

function submitCreatePo(event) {
    if (event) event.preventDefault();
    const select = document.getElementById('po_ingredient_select');
    const ingName = select ? select.value : '';
    const qty = parseFloat(document.getElementById('po_qty').value) || 0;
    const unit = document.getElementById('po_unit').value;
    const supplier = document.getElementById('po_supplier').value;
    const deadline = document.getElementById('po_deadline').value;
    const note = document.getElementById('po_note').value;

    if (!ingName || qty <= 0) {
        showKitchenToast('Vui lòng chọn nguyên liệu và số lượng hợp lệ!', 'warning');
        return;
    }

    const randomSuffix = Math.floor(100 + Math.random() * 900);
    const newPo = {
        id: `PO-${Date.now()}`,
        code: `#PO-KTC-${randomSuffix}`,
        ingredientName: ingName,
        qty: qty,
        unit: unit,
        supplier: supplier,
        deadline: deadline,
        note: note,
        status: 'shipping',
        createdAt: new Date().toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })
    };

    currentPurchaseOrders.unshift(newPo);
    savePurchaseOrders();
    closeCreatePoModal();
    renderPurchaseOrdersTable();

    showKitchenToast(`✓ Đã tạo phiếu yêu cầu nhập hàng: ${qty} ${unit} ${ingName}!`, 'success');
}

async function confirmPoReceived(poId) {
    const po = currentPurchaseOrders.find(p => p.id === poId);
    if (!po || po.status === 'completed') return;

    const isConfirmed = await window.showNutriConfirm({
        title: 'Xác nhận nhập kho nguyên liệu',
        poCode: po.code || `#PO-${po.id}`,
        itemName: po.ingredientName,
        quantity: `+${po.qty} ${po.unit}`,
        supplier: po.supplier || 'Nhà cung cấp NutriBite',
        confirmText: '✅ Xác nhận nhập kho'
    });

    if (!isConfirmed) return;

    // Cộng số lượng vào kho thực tế
    const item = currentInventory.find(i => i.name.toLowerCase() === po.ingredientName.toLowerCase());
    if (item) {
        item.qty = Math.round((item.qty + po.qty) * 10) / 10;
        saveInventoryData();
        renderInventoryTable();
        if (typeof updateKitchenKpis === 'function') updateKitchenKpis();
    }

    po.status = 'completed';
    savePurchaseOrders();
    renderPurchaseOrdersTable();

    showKitchenToast(`🎉 Đã nhập kho +${po.qty} ${po.unit} ${po.ingredientName} thành công!`, 'success');
}

// ------------------------------------------
// ADD INVENTORY MODAL
// ------------------------------------------
function openAddInventoryModal() {
    const modal = document.getElementById('add-inventory-modal');
    if (modal) modal.style.display = 'flex';
}

function closeAddInventoryModal() {
    const modal = document.getElementById('add-inventory-modal');
    if (modal) modal.style.display = 'none';
}

function submitAddInventory(event) {
    if (event) event.preventDefault();
    const name = document.getElementById('inv_name').value.trim();
    const category = document.getElementById('inv_cat').value;
    const unit = document.getElementById('inv_unit').value.trim();
    const qty = parseFloat(document.getElementById('inv_qty').value) || 0;
    const min = parseFloat(document.getElementById('inv_min').value) || 0;
    const batch = document.getElementById('inv_batch').value.trim() || 'LÔ-MOI';
    const expiry = document.getElementById('inv_expiry').value.trim() || '15 ngày';

    if (!name) return;

    let catName = '🥩 Đạm sạch';
    if (category === 'veg') catName = '🥦 Rau củ sạch';
    else if (category === 'carb') catName = '🌾 Tinh bột tốt';
    else if (category === 'sauce') catName = '🫒 Sốt & Hạt';

    currentInventory.push({ 
        id: Date.now(), 
        name, 
        category, 
        categoryName: catName, 
        unit, 
        qty, 
        min, 
        batch, 
        expiry, 
        supplier: 'Đối tác mới' 
    });

    saveInventoryData();
    closeAddInventoryModal();
    renderInventoryTable();
    document.getElementById('addInventoryForm').reset();

    if (typeof showToast === 'function') {
        showToast(`✓ Đã thêm nguyên liệu mới "${name}" vào kho Bếp!`, 'success');
    }
}

// ==========================================
// 5. TAB 4: THỰC ĐƠN & CÔNG THỨC (MENU & 86-SWITCH)
// ==========================================
let menuCategory = 'all';
let menuSearchTerm = '';

async function loadKitchenMenu() {
    try {
        const foods = await apiFetch('/Foods');
        allFoodsList = Array.isArray(foods) && foods.length > 0 ? foods : getFallbackFoods();
    } catch(e) {
        allFoodsList = getFallbackFoods();
    }

    const countAllEl = document.getElementById('menu-count-all');
    if (countAllEl) countAllEl.innerText = allFoodsList.length;

    renderKitchenMenu();
}

function getFallbackFoods() {
    return [
        { id: 1, name: 'Cơm gạo lứt ức gà áp chảo', category: 'Bữa chính EatClean', price: 65000, calories: 350, protein: 35, carbs: 45, fat: 5, ingredients: '180g Ức gà phi lê, 150g Cơm gạo lứt ST25, 80g Bông cải xanh, sốt mè rang', isAvailable: true, imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=500&q=80' },
        { id: 2, name: 'Thăn bò Úc áp chảo măng tây sốt tiêu', category: 'Tăng cơ giàu đạm', price: 95000, calories: 420, protein: 38, carbs: 35, fat: 12, ingredients: '160g Thăn bò Úc, 140g Khoai lang mật, 80g Măng tây xanh, sốt tiêu đen', isAvailable: true, imageUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=80' },
        { id: 3, name: 'Cá hồi Na Uy sốt bơ chanh thảo mộc', category: 'Bữa chính EatClean', price: 115000, calories: 380, protein: 34, carbs: 20, fat: 15, ingredients: '160g Cá hồi tươi, 120g Khoai lang nghiền, 100g Bông cải & cà chua bi', isAvailable: true, imageUrl: 'https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=500&q=80' },
        { id: 4, name: 'Salad tôm sú bóc nõn & bơ sáp Hass', category: 'Giảm mỡ ít Carb', price: 85000, calories: 290, protein: 28, carbs: 12, fat: 9, ingredients: '140g Tôm sú, 60g Bơ sáp, 120g Xà lách Romaine, trứng gà luộc, sốt mè', isAvailable: true, imageUrl: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=500&q=80' },
        { id: 5, name: 'Đậu phụ non nướng giấy bạc hạt chia', category: 'Thuần chay Detox', price: 55000, calories: 280, protein: 20, carbs: 32, fat: 7, ingredients: '180g Đậu phụ mơ organic, 100g Nấm đùi gà, 150g Cơm gạo lứt huyết rồng', isAvailable: true, imageUrl: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=500&q=80' },
        { id: 6, name: 'Overnight Oats dâu tây & hạt chia', category: 'Bữa sáng & Ăn nhẹ', price: 45000, calories: 280, protein: 14, carbs: 46, fat: 6, ingredients: '80g Yến mạch Rolled Oats, 120ml Sữa hạnh nhân, 80g Sữa chua Hy Lạp, dâu tây', isAvailable: true, imageUrl: 'https://images.unsplash.com/photo-1505253716362-afaea1d3d1af?auto=format&fit=crop&w=500&q=80' }
    ];
}

function setMenuCategory(cat) {
    menuCategory = cat;
    document.querySelectorAll('#menu-filter-pills .filter-pill').forEach(btn => {
        if (btn.getAttribute('data-cat') === cat) btn.classList.add('active');
        else if (btn.getAttribute('data-cat')) btn.classList.remove('active');
    });
    renderKitchenMenu();
}

function filterMenu() {
    const input = document.getElementById('menu-search-input');
    menuSearchTerm = input ? input.value.trim().toLowerCase() : '';
    renderKitchenMenu();
}

function renderKitchenMenu() {
    const container = document.getElementById('menu-container');
    if (!container) return;

    let items = allFoodsList;

    // Filter by category
    if (menuCategory === 'eatclean') {
        items = items.filter(f => (f.category || '').toLowerCase().includes('eatclean') || (f.name || '').toLowerCase().includes('cơm'));
    } else if (menuCategory === 'high-protein') {
        items = items.filter(f => (f.protein || 0) >= 30 || (f.category || '').toLowerCase().includes('tăng cơ'));
    } else if (menuCategory === 'low-carb') {
        items = items.filter(f => (f.carbs || 0) <= 25 || (f.category || '').toLowerCase().includes('giảm mỡ') || (f.category || '').toLowerCase().includes('salad'));
    } else if (menuCategory === 'avail-only') {
        items = items.filter(f => f.isAvailable !== false);
    }

    // Filter by search
    if (menuSearchTerm) {
        items = items.filter(f => 
            (f.name && f.name.toLowerCase().includes(menuSearchTerm)) ||
            (f.category && f.category.toLowerCase().includes(menuSearchTerm)) ||
            (f.ingredients && f.ingredients.toLowerCase().includes(menuSearchTerm))
        );
    }

    if (items.length === 0) {
        container.innerHTML = `
            <div style="grid-column: 1/-1; text-align:center; padding: 4rem; background:#fff; border-radius:20px; border:1px solid #E2E8F0; color:#888;">
                <h3 style="color:#0F172A;">Không tìm thấy món ăn nào phù hợp với bộ lọc.</h3>
                <p style="margin-top:4px;">Thử tìm kiếm với từ khóa khác hoặc bấm nút "Tất cả món".</p>
            </div>
        `;
        return;
    }

    const defaultImg = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=500&q=80';

    container.innerHTML = items.map(food => {
        const isAvail = food.isAvailable !== false;

        return `
            <div class="menu-dish-card ${!isAvail ? 'dish-unavailable' : ''}" id="food-card-${food.id}">
                <div class="dish-card-img-wrap">
                    <img src="${food.imageUrl || defaultImg}" alt="${escapeHtml(food.name)}" class="dish-card-img" onerror="this.onerror=null; this.src='${defaultImg}';">
                    ${!isAvail ? `<div class="dish-card-out-badge">⛔ TẠM HẾT MÓN (BẾP HẾT NGUYÊN LIỆU)</div>` : ''}
                </div>
                <div class="dish-card-body">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                        <div>
                            <h4 style="font-size:1.08rem; font-weight:850; color:#0F172A; margin:0 0 4px 0;">${escapeHtml(food.name)}</h4>
                            <span style="background:#F1F5F9; color:#475569; font-size:0.75rem; font-weight:750; padding:2px 8px; border-radius:6px;">
                                ${escapeHtml(food.category || 'Ăn Sạch Chuẩn Macro')}
                            </span>
                        </div>
                        <strong style="color:#059669; font-size:1.05rem; white-space:nowrap;">${Number(food.price || 0).toLocaleString('vi-VN')} đ</strong>
                    </div>

                    <!-- Macro Pills Facts -->
                    <div style="display:flex; gap:6px; flex-wrap:wrap; font-size:0.8rem; font-weight:700;">
                        <span style="background:#FEF2F2; color:#DC2626; padding:3px 8px; border-radius:6px;">🔥 ${food.calories || 350} Kcal</span>
                        <span style="background:#EFF6FF; color:#2563EB; padding:3px 8px; border-radius:6px;">🥩 ${food.protein || 30}g P</span>
                        <span style="background:#F0FDF4; color:#16A34A; padding:3px 8px; border-radius:6px;">🌾 ${food.carbs || 40}g C</span>
                        <span style="background:#FFFBEB; color:#D97706; padding:3px 8px; border-radius:6px;">🥑 ${food.fat || 8}g F</span>
                    </div>

                    <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:8px 10px; font-size:0.8rem; color:#475569; line-height:1.4;">
                        <strong>Thành phần:</strong> ${escapeHtml(food.ingredients || 'Thịt tươi nguyên bản, rau hữu cơ VietGAP, dầu ô-liu')}
                    </div>

                    <!-- Bottom Bar: Recipe SOP + 86-Switch Toggle -->
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto; padding-top:10px; border-top:1px solid #F1F5F9;">
                        <button type="button" class="btn-refresh-kds" style="background:#0F172A; padding:6px 12px; font-size:0.8rem;" onclick="openRecipeModal('${escapeHtml(food.name)}', ${food.calories || 350}, ${food.protein || 30}, ${food.carbs || 40}, ${food.fat || 8}, '${escapeHtml(food.ingredients || '')}')">
                            ⚖️ Công thức gram (SOP)
                        </button>

                        <div class="switch-86-wrap ${isAvail ? 'active' : ''}" onclick="toggleFoodAvailability(${food.id})" title="Nhấn để Bật/Tắt còn món trong ca">
                            <div class="switch-86-toggle"></div>
                            <span class="switch-86-label">${isAvail ? '🟢 Đang phục vụ' : '🔴 Hết món (86)'}</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

async function toggleFoodAvailability(foodId) {
    try {
        const res = await apiFetch(`/Kitchen/foods/${foodId}/toggle-availability`, 'PUT');
        const food = allFoodsList.find(f => f.id === foodId);
        if (food) food.isAvailable = res.isAvailable;

        if (typeof showToast === 'function') {
            showToast(`✓ Đã đổi trạng thái món: ${res.isAvailable ? '🟢 Đang phục vụ' : '🔴 Báo tạm hết món (86)'}`, res.isAvailable ? 'success' : 'warning');
        }
        renderKitchenMenu();
    } catch(err) {
        // Fallback local toggle nếu API gặp sự cố
        const food = allFoodsList.find(f => f.id === foodId);
        if (food) {
            food.isAvailable = food.isAvailable === false ? true : false;
            if (typeof showToast === 'function') {
                showToast(`✓ Đã đổi trạng thái món: ${food.isAvailable ? '🟢 Đang phục vụ' : '🔴 Báo tạm hết món (86)'}`, food.isAvailable ? 'success' : 'warning');
            }
            renderKitchenMenu();
        }
    }
}

// ==========================================
// 6. MODALS: RECIPE SOP POPUP & NUTRILABEL PRINT
// ==========================================
function openRecipeModal(dishName, cal, p, c, f, ingredientsStr) {
    const modal = document.getElementById('recipe-modal');
    const titleEl = document.getElementById('recipe-modal-title');
    const bodyEl = document.getElementById('recipe-modal-body');
    if (!modal || !titleEl || !bodyEl) return;

    titleEl.innerText = `⚖️ Chuẩn Chế Biến NutriBite (SOP): ${dishName}`;

    // Tìm bảng công thức tương ứng
    const lower = dishName.toLowerCase();
    let propKey = 'cơm gạo lứt ức gà';
    if (lower.includes('bò')) propKey = 'bò';
    else if (lower.includes('cá hồi')) propKey = 'cá hồi';
    else if (lower.includes('tôm')) propKey = 'tôm';
    else if (lower.includes('chay') || lower.includes('đậu phụ') || lower.includes('nấm')) propKey = 'chay';
    else if (lower.includes('salad')) propKey = 'salad';
    else if (lower.includes('sinh tố') || lower.includes('oats') || lower.includes('yến mạch')) propKey = 'sinh tố';
    else if (lower.includes('trứng') || lower.includes('bánh mì')) propKey = 'trứng';
    else if (lower.includes('ức gà') || lower.includes('chicken')) propKey = 'ức gà';

    const ingredientsList = RECIPE_PROPORTIONS[propKey] || RECIPE_PROPORTIONS['cơm gạo lứt ức gà'];

    bodyEl.innerHTML = `
        <div style="background:#F8FAFC; border:1.5px solid #E2E8F0; padding:14px 16px; border-radius:14px; margin-bottom:14px;">
            <div style="font-size:0.86rem; color:#475569;">
                <strong>Tiêu chuẩn khẩu phần:</strong> 1 Suất ăn dinh dưỡng tiêu chuẩn (Macro Balanced Clean Meal)
            </div>
            <div style="color:#059669; font-weight:850; font-size:1.05rem; margin-top:4px;">
                🔥 ${cal} Kcal • Đạm: ${p}g • Tinh bột: ${c}g • Chất béo tốt: ${f}g
            </div>
        </div>

        <h4 style="font-size:0.95rem; font-weight:850; color:#0F172A; margin: 12px 0 8px 0;">
            1. Bảng Định Lượng Gram Nguyên Liệu Sống (Cân tiểu ly chuẩn):
        </h4>
        <table style="width:100%; border-collapse:collapse; font-size:0.88rem; margin-bottom:14px;">
            <thead>
                <tr style="background:#F1F5F9; text-align:left;">
                    <th style="padding:8px 10px; border-bottom:1px solid #CBD5E1;">Nguyên Liệu Tươi</th>
                    <th style="padding:8px 10px; border-bottom:1px solid #CBD5E1;">Khối Lượng Gram</th>
                    <th style="padding:8px 10px; border-bottom:1px solid #CBD5E1;">Nhiệt Độ & Lưu Ý Bếp</th>
                </tr>
            </thead>
            <tbody>
                ${ingredientsList.map(item => `
                    <tr>
                        <td style="padding:8px 10px; border-bottom:1px solid #F1F5F9;"><strong>${item.name}</strong></td>
                        <td style="padding:8px 10px; border-bottom:1px solid #F1F5F9; color:#DC2626; font-weight:900;">${item.qty}</td>
                        <td style="padding:8px 10px; border-bottom:1px solid #F1F5F9; color:#475569; font-size:0.82rem;">${item.note}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>

        <h4 style="font-size:0.95rem; font-weight:850; color:#0F172A; margin: 12px 0 8px 0;">
            2. Quy Trình Chế Biến 4 Bước Chuẩn Bếp EatClean NutriBite:
        </h4>
        <div style="display:flex; flex-direction:column; gap:8px; font-size:0.84rem; color:#334155; margin-bottom:12px;">
            <div style="display:flex; gap:8px; align-items:flex-start;">
                <span style="background:#10B981; color:#fff; width:20px; height:20px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-size:0.75rem; font-weight:900; flex-shrink:0;">1</span>
                <span><strong>Sơ chế & Cân gram:</strong> Dùng cân tiểu ly điện tử cân chính xác từng gram thịt, tinh bột và rau củ sống theo bảng định lượng.</span>
            </div>
            <div style="display:flex; gap:8px; align-items:flex-start;">
                <span style="background:#10B981; color:#fff; width:20px; height:20px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-size:0.75rem; font-weight:900; flex-shrink:0;">2</span>
                <span><strong>Kiểm soát nhiệt độ:</strong> Áp chảo thịt với 5ml dầu ô-liu ở 180°C trong 6-8 phút; hấp rau củ 100°C trong 4 phút để giữ trọn sắc tố và vitamin.</span>
            </div>
            <div style="display:flex; gap:8px; align-items:flex-start;">
                <span style="background:#10B981; color:#fff; width:20px; height:20px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-size:0.75rem; font-weight:900; flex-shrink:0;">3</span>
                <span><strong>Đóng khay bã mía:</strong> Sắp xếp ngăn nắp vào khay sinh học 2-3 ngăn chịu nhiệt, rau củ và thịt tách biệt với cơm gạo lứt.</span>
            </div>
            <div style="display:flex; gap:8px; align-items:flex-start;">
                <span style="background:#10B981; color:#fff; width:20px; height:20px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-size:0.75rem; font-weight:900; flex-shrink:0;">4</span>
                <span><strong>Niêm phong & Dán tem:</strong> Đóng nắp kín, dán tem decal Macro Nutrition Facts niêm phong hộp và chuyển quầy chờ Shipper.</span>
            </div>
        </div>

        <div style="background:#ECFDF5; border:1px solid #A7F3D0; padding:10px 14px; border-radius:10px; font-size:0.82rem; color:#065F46; line-height:1.4;">
            💡 <strong>Cam kết Bếp NutriBite:</strong> Không dùng đường cát trắng, bột ngọt hoặc dầu ăn chiên lại. Đảm bảo sai số Calo không vượt quá ±5%.
        </div>
    `;

    modal.style.display = 'flex';
}

function closeRecipeModal() {
    const modal = document.getElementById('recipe-modal');
    if (modal) modal.style.display = 'none';
}

function openMacroLabelModal(orderId) {
    const order = allKitchenOrders.find(o => o.id === orderId);
    if (!order) return;

    const modal = document.getElementById('macro-label-modal');
    if (!modal) return;

    const codeEl = document.getElementById('lbl-order-code');
    const timeEl = document.getElementById('lbl-pack-time');
    const custEl = document.getElementById('lbl-customer');
    const phoneEl = document.getElementById('lbl-phone');
    const typeEl = document.getElementById('lbl-type');
    const dishEl = document.getElementById('lbl-dish-name');

    const calEl = document.getElementById('lbl-cal');
    const proEl = document.getElementById('lbl-pro');
    const carbEl = document.getElementById('lbl-carb');
    const fatEl = document.getElementById('lbl-fat');

    const now = new Date();
    const timeStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' • ' + now.toLocaleDateString('vi-VN');

    if (codeEl) codeEl.innerText = `#DH${String(order.id).padStart(5, '0')}`;
    if (timeEl) timeEl.innerText = timeStr;
    if (custEl) custEl.innerText = order.customerName || 'Nguyễn Quang Nhật';
    if (phoneEl) phoneEl.innerText = order.customerPhone || '0705956765';
    if (typeEl) {
        const tableMatch = (order.note || '').match(/\[BÀN\s+([^\]]+)\]/i) || (order.note || '').match(/(Bàn\s+\d+)/i);
        const tableLabel = tableMatch ? tableMatch[1] : 'Tại bàn';
        typeEl.innerText = order.orderType === 'DineIn'
            ? `🍽️ Ăn tại quán (${tableLabel})`
            : (order.orderType === 'Takeaway' ? '🛍️ Mang về tại quầy' : '🛵 Giao hàng tận nơi (NutriBite Fast)');
    }

    const firstDish = (order.details && order.details[0]) ? order.details[0] : { name: 'Cơm gạo lứt ức gà áp chảo', quantity: 1, calories: 350, protein: 35, carbs: 45, fat: 5 };
    const itemsSummary = (order.details || []).map(d => `${d.name} (x${d.quantity})`).join(' + ');

    if (dishEl) dishEl.innerText = itemsSummary || `${firstDish.name} (x${firstDish.quantity || 1})`;
    if (calEl) calEl.innerText = `${firstDish.calories || 350} Kcal`;
    if (proEl) proEl.innerText = `${firstDish.protein || 35}g`;
    if (carbEl) carbEl.innerText = `${firstDish.carbs || 45}g`;
    if (fatEl) fatEl.innerText = `${firstDish.fat || 5}g`;

    modal.style.display = 'flex';
}

function closeMacroLabelModal() {
    const modal = document.getElementById('macro-label-modal');
    if (modal) modal.style.display = 'none';
}

function printMacroSticker() {
    window.print();
}

// ==========================================
// 7. TAB 5: PROFILE & SETTINGS
// ==========================================
function getKitchenSettings() {
    try {
        const s = localStorage.getItem('nutribite_kds_settings');
        if (s) return JSON.parse(s);
    } catch(e) {}
    return {
        chefName: 'Chef: Trần Minh Quân',
        hotline: '0236 388 9999',
        shiftTime: 'Ca 1 & 2: 05:30 - 20:00',
        delayThreshold: 15,
        autoRefresh: 10,
        soundEnabled: true,
        urgentVisual: true
    };
}

async function loadProfile() {
    let name = 'Chef: Trần Minh Quân';
    try {
        const profile = await apiFetch('/Profile/me');
        if (profile && profile.fullName) name = profile.fullName;
    } catch(e) {}

    const settings = getKitchenSettings();
    if (settings && settings.chefName) name = settings.chefName;

    const sidebarName = document.getElementById('sidebar-name');
    const chefInput = document.getElementById('k_chef_name');
    if (sidebarName) sidebarName.innerText = name.startsWith('Chef:') ? name : `Chef: ${name}`;
    if (chefInput) chefInput.value = name;
}

function loadKitchenSettings() {
    const s = getKitchenSettings();
    const chefInput = document.getElementById('k_chef_name');
    const hotlineInput = document.getElementById('k_hotline');
    const shiftInput = document.getElementById('k_shift_time');
    const delaySelect = document.getElementById('k_delay_threshold');
    const refreshSelect = document.getElementById('k_auto_refresh');
    const soundChk = document.getElementById('cfg_sound');
    const urgentChk = document.getElementById('cfg_urgent');

    if (chefInput && s.chefName) chefInput.value = s.chefName;
    if (hotlineInput && s.hotline) hotlineInput.value = s.hotline;
    if (shiftInput && s.shiftTime) shiftInput.value = s.shiftTime;
    if (delaySelect && s.delayThreshold) delaySelect.value = String(s.delayThreshold);
    if (refreshSelect && s.autoRefresh !== undefined) refreshSelect.value = String(s.autoRefresh);
    if (soundChk && s.soundEnabled !== undefined) soundChk.checked = s.soundEnabled;
    if (urgentChk && s.urgentVisual !== undefined) urgentChk.checked = s.urgentVisual;
}

function saveKitchenSettings(event) {
    if (event) event.preventDefault();
    const chefName = document.getElementById('k_chef_name').value.trim() || 'Chef: Trần Minh Quân';
    const hotline = document.getElementById('k_hotline').value.trim() || '0236 388 9999';
    const shiftTime = document.getElementById('k_shift_time').value.trim() || 'Ca 1 & 2: 05:30 - 20:00';
    const delayThreshold = parseInt(document.getElementById('k_delay_threshold').value || 15, 10);
    const autoRefresh = parseInt(document.getElementById('k_auto_refresh').value || 10, 10);
    const soundEnabled = document.getElementById('cfg_sound')?.checked !== false;
    const urgentVisual = document.getElementById('cfg_urgent')?.checked !== false;

    const newSettings = {
        chefName,
        hotline,
        shiftTime,
        delayThreshold,
        autoRefresh,
        soundEnabled,
        urgentVisual
    };

    localStorage.setItem('nutribite_kds_settings', JSON.stringify(newSettings));

    const sidebarName = document.getElementById('sidebar-name');
    if (sidebarName) sidebarName.innerText = chefName.startsWith('Chef:') ? chefName : `Chef: ${chefName}`;

    // Áp dụng lại timer làm mới tự động theo cấu hình vừa lưu
    setupKdsAutoRefresh();

    // Cập nhật lại phiếu KDS với ngưỡng cảnh báo mới
    renderKitchenOrders();

    showKitchenToast('✓ Đã lưu cấu hình Trạm Bếp KDS (Tự làm mới mỗi ' + autoRefresh + 's)!', 'success');
}

// Test Audio Chime
function testKitchenChime() {
    playKitchenChime(true);
    if (typeof showToast === 'function') {
        showToast('🔊 Đang phát thử chuông báo KDS (NutriBite Chime)...', 'info');
    }
}

// Kitchen Audio Chime
function playKitchenChime(force = false) {
    const s = getKitchenSettings();
    if (!force && s.soundEnabled === false) return;

    try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
        osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.15); // A5

        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.4);

        osc.connect(gain);
        gain.connect(audioCtx.destination);

        osc.start();
        osc.stop(audioCtx.currentTime + 0.4);
    } catch(e) {
        // AudioContext not allowed before user interaction
    }
}

// Handle password change
const passwordForm = document.getElementById('passwordForm');
if (passwordForm) {
    passwordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const pass = document.getElementById('p_pass').value;
        if (!pass || pass.length < 6) {
            showKitchenToast('Mật khẩu mới phải có tối thiểu 6 ký tự!', 'warning');
            return;
        }
        try {
            await apiFetch('/Profile/password', 'PUT', pass);
            showKitchenToast('✓ Đổi mật khẩu tài khoản thành công!', 'success');
            passwordForm.reset();
        } catch(err) {
            showKitchenToast('Lỗi: ' + (err?.message || 'Không thể đổi mật khẩu.'), 'error');
        }
    });
}

// ==========================================
// 8. CUSTOM NUTRI CONFIRM MODAL & TOP-RIGHT TOAST
// ==========================================
function ensureKitchenToastStyles() {
    if (document.getElementById('nutri-kitchen-toast-style')) return;
    const style = document.createElement('style');
    style.id = 'nutri-kitchen-toast-style';
    style.textContent = `
        #nutri-kitchen-toast-container {
            position: fixed;
            top: 24px;
            right: 24px;
            z-index: 100000;
            display: flex;
            flex-direction: column;
            gap: 10px;
            pointer-events: none;
        }
        .nutri-k-toast {
            min-width: 280px;
            max-width: 420px;
            padding: 14px 18px;
            border-radius: 14px;
            color: #fff;
            font-weight: 700;
            font-size: 0.9rem;
            box-shadow: 0 12px 28px rgba(15, 23, 42, 0.18);
            display: flex;
            align-items: center;
            gap: 10px;
            animation: slideInRight 0.25s cubic-bezier(0.16, 1, 0.3, 1);
            pointer-events: auto;
        }
        .nutri-k-toast.success { background: #10B981; }
        .nutri-k-toast.warning { background: #F59E0B; }
        .nutri-k-toast.error { background: #EF4444; }
        .nutri-k-toast.info { background: #0F172A; }
        @keyframes slideInRight {
            from { opacity: 0; transform: translateX(24px); }
            to { opacity: 1; transform: translateX(0); }
        }
        #nutriKitchenConfirmModal {
            position: fixed;
            inset: 0;
            z-index: 99999;
            display: none;
            align-items: center;
            justify-content: center;
            background: rgba(15, 23, 42, 0.55);
            backdrop-filter: blur(4px);
            -webkit-backdrop-filter: blur(4px);
            padding: 16px;
        }
        #nutriKitchenConfirmModal.open {
            display: flex;
            animation: fadeIn 0.2s ease-out;
        }
        .nutri-kconfirm-card {
            background: #FFFFFF;
            border-radius: 20px;
            max-width: 440px;
            width: 100%;
            padding: 26px 24px 22px;
            box-shadow: 0 24px 48px rgba(15, 23, 42, 0.22);
            border: 1px solid #E2E8F0;
            animation: slideUp 0.24s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .nutri-kconfirm-icon {
            width: 58px;
            height: 58px;
            border-radius: 50%;
            background: #D1FAE5;
            color: #059669;
            display: flex;
            align-items: center;
            justify-content: center;
            margin: 0 auto 14px;
            font-size: 1.55rem;
        }
        .nutri-kconfirm-title {
            text-align: center;
            font-size: 19px;
            font-weight: 800;
            color: #0F172A;
            margin: 0 0 16px;
        }
        .nutri-kconfirm-summary {
            background: #F8FAFC;
            border: 1px solid #E2E8F0;
            border-radius: 12px;
            padding: 14px;
            display: flex;
            flex-direction: column;
            gap: 9px;
            margin-bottom: 20px;
            font-size: 0.9rem;
        }
        .nutri-kconfirm-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 12px;
        }
        .nutri-kconfirm-row span.lbl { color: #64748B; font-weight: 600; font-size: 0.85rem; }
        .nutri-kconfirm-qty-badge {
            background: #DCFCE7;
            color: #15803D;
            font-weight: 800;
            padding: 3px 10px;
            border-radius: 999px;
            font-size: 0.85rem;
        }
        .nutri-kconfirm-actions {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 12px;
        }
        .nutri-kconfirm-cancel {
            background: #F1F5F9;
            color: #475569;
            border: none;
            border-radius: 12px;
            padding: 12px 16px;
            font-size: 0.92rem;
            font-weight: 700;
            cursor: pointer;
            transition: background 0.15s ease;
        }
        .nutri-kconfirm-cancel:hover { background: #E2E8F0; }
        .nutri-kconfirm-ok {
            background: #10B981;
            color: #FFFFFF;
            border: none;
            border-radius: 12px;
            padding: 12px 16px;
            font-size: 0.92rem;
            font-weight: 700;
            cursor: pointer;
            transition: background 0.15s ease;
        }
        .nutri-kconfirm-ok:hover { background: #059669; }
    `;
    document.head.appendChild(style);
}

function showKitchenToast(message, type = 'success') {
    ensureKitchenToastStyles();
    let container = document.getElementById('nutri-kitchen-toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'nutri-kitchen-toast-container';
        document.body.appendChild(container);
    }
    while (container.children.length >= 3) {
        container.removeChild(container.firstChild);
    }
    const toast = document.createElement('div');
    toast.className = `nutri-k-toast ${type}`;
    toast.innerHTML = `<span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(20px)';
        toast.style.transition = 'all 0.2s ease';
        setTimeout(() => toast.remove(), 220);
    }, 3200);
}

window.showNutriConfirm = function(options = {}) {
    ensureKitchenToastStyles();
    return new Promise((resolve) => {
        let modal = document.getElementById('nutriKitchenConfirmModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'nutriKitchenConfirmModal';
            modal.innerHTML = `
                <div class="nutri-kconfirm-card">
                    <div class="nutri-kconfirm-icon">📦</div>
                    <h3 class="nutri-kconfirm-title" id="nkc-title">Xác nhận nhập kho nguyên liệu</h3>
                    <div class="nutri-kconfirm-summary">
                        <div class="nutri-kconfirm-row">
                            <span class="lbl">Mã phiếu</span>
                            <strong id="nkc-pocode" style="color:#0F172A;">#PO-000</strong>
                        </div>
                        <div class="nutri-kconfirm-row">
                            <span class="lbl">Nguyên liệu</span>
                            <strong id="nkc-item" style="color:#0F172A; text-align:right;">---</strong>
                        </div>
                        <div class="nutri-kconfirm-row">
                            <span class="lbl">Số lượng nhập</span>
                            <span class="nutri-kconfirm-qty-badge" id="nkc-qty">+0</span>
                        </div>
                        <div class="nutri-kconfirm-row">
                            <span class="lbl">Nhà cung cấp</span>
                            <em id="nkc-supplier" style="color:#334155; text-align:right;">---</em>
                        </div>
                    </div>
                    <div class="nutri-kconfirm-actions">
                        <button type="button" class="nutri-kconfirm-cancel" id="nkc-btn-cancel">Hủy bỏ</button>
                        <button type="button" class="nutri-kconfirm-ok" id="nkc-btn-ok">✅ Xác nhận nhập kho</button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
        }

        document.getElementById('nkc-title').innerText = options.title || 'Xác nhận nhập kho nguyên liệu';
        document.getElementById('nkc-pocode').innerText = options.poCode || '#PO';
        document.getElementById('nkc-item').innerText = options.itemName || '---';
        document.getElementById('nkc-qty').innerText = options.quantity || '+0';
        document.getElementById('nkc-supplier').innerText = options.supplier || '---';
        document.getElementById('nkc-btn-ok').innerText = options.confirmText || '✅ Xác nhận nhập kho';

        const cleanup = (result) => {
            modal.classList.remove('open');
            modal.style.display = 'none';
            document.removeEventListener('keydown', onKeyDown);
            modal.removeEventListener('click', onBackdropClick);
            cancelBtn.removeEventListener('click', onCancel);
            okBtn.removeEventListener('click', onConfirm);
            resolve(result);
        };

        const onCancel = () => cleanup(false);
        const onConfirm = () => cleanup(true);
        const onBackdropClick = (e) => { if (e.target === modal) cleanup(false); };
        const onKeyDown = (e) => { if (e.key === 'Escape') cleanup(false); };

        const cancelBtn = document.getElementById('nkc-btn-cancel');
        const okBtn = document.getElementById('nkc-btn-ok');
        cancelBtn.addEventListener('click', onCancel);
        okBtn.addEventListener('click', onConfirm);
        modal.addEventListener('click', onBackdropClick);
        document.addEventListener('keydown', onKeyDown);

        modal.style.display = 'flex';
        modal.classList.add('open');
    });
};

function logoutStaff(e) {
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
    document.cookie = "token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
    document.cookie = "gw_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
    window.location.replace('/login.html');
}
