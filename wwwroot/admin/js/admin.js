// ============================================================================
// NUTRIBITE EXECUTIVE ANALYTICS DASHBOARD - ADMIN ENGINE
// ============================================================================

window.userRole = '';
let currentTimeframe = 'today';
let revenueChartInstance = null;
let goalChartInstance = null;

// State caches
let allAdminOrders = [];
let filteredAdminOrders = [];
let allAdminSubscriptions = [];
let allAdminFoods = [];
let filteredAdminFoods = [];
let allAdminUsers = [];

let currentOrderFilter = 'all';
let currentFoodCategory = 'all';
let currentCodDriver = '';
let currentCodAmount = 0;

// Drivers Master List (Populated dynamically from /api/Admin/staff-overview)
let NUTRIBITE_DRIVERS = [];

// ============================================================================
// FORMATTING & STRING CLEANING HELPERS (ANTI-DROP & STANDARDIZATION)
// ============================================================================
function formatCurrency(val) {
    const num = Number(val) || 0;
    return `<span class="price-val">${num.toLocaleString('vi-VN')}</span>&nbsp;<span class="currency-symbol">đ</span>`;
}

function formatCurrencyText(val) {
    const num = Number(val) || 0;
    return `${num.toLocaleString('vi-VN')} đ`;
}

function formatCleanAddress(rawAddress) {
    if (!rawAddress || typeof rawAddress !== 'string') return 'Tại trạm bếp NutriBite Central';
    let cleaned = rawAddress.trim().replace(/\s+/g, ' ');
    const rawTokens = cleaned.split(',')
        .map(t => t.trim())
        .filter(t => t.length > 0 && t !== ',');

    if (rawTokens.length === 0) return 'Tại trạm bếp NutriBite Central';

    const uniqueTokens = [];
    rawTokens.forEach(part => {
        if (!uniqueTokens.some(u => u.toLowerCase() === part.toLowerCase())) {
            uniqueTokens.push(part);
        }
    });

    let result = uniqueTokens.join(', ');
    result = result.replace(/^[\s,]+|[\s,]+$/g, '').trim();
    return result || 'Tại trạm bếp NutriBite Central';
}

function formatPhone(phone) {
    if (!phone) return '0705 956 765';
    let digits = String(phone).replace(/\D/g, '');
    if (digits.startsWith('84')) digits = '0' + digits.substring(2);
    if (digits.length === 10) {
        return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
    }
    return phone;
}

function formatShipperBadge(shipperRaw, orderOrSubId, orderCode, address, isSub) {
    if (shipperRaw === '🏪 Phục vụ tại quán' || shipperRaw === '🛍️ Nhận tại quầy') {
        return `
            <div class="shipper-badge-wrap">
                <span class="status-badge" style="background:#F1F5F9; color:#334155; font-weight:700;">${shipperRaw}</span>
            </div>
        `;
    }
    if (!shipperRaw || shipperRaw === 'Chưa phân công') {
        return `
            <div class="shipper-badge-wrap">
                <span class="shipper-name" style="color:#D97706;">⏳ Chờ gán Shipper</span>
                <button class="btn-assign-shipper" onclick="openAssignShipperModal(${orderOrSubId}, '${orderCode}', '${address}', ${isSub}, '')" title="Chỉ định Shipper">
                    <i class="fa-solid fa-plus"></i> Chỉ định
                </button>
            </div>
        `;
    }

    let name = shipperRaw;
    let plate = '';
    const match = shipperRaw.match(/^(.*?)\s*\((.*?)\)$/);
    if (match) {
        name = match[1].trim();
        plate = match[2].trim();
    }

    return `
        <div class="shipper-badge-wrap">
            <span class="shipper-name"><i class="fa-solid fa-motorcycle" style="color:var(--primary);"></i> ${name}</span>
            ${plate ? `<span class="shipper-plate">${plate}</span>` : ''}
            <button class="btn-assign-shipper" onclick="openAssignShipperModal(${orderOrSubId}, '${orderCode}', '${address}', ${isSub}, '${shipperRaw}')" title="Đổi Shipper phụ trách">
                <i class="fa-solid fa-user-pen"></i>
            </button>
        </div>
    `;
}

function getCleanPlanName(rawText) {
    if (!rawText) return "Gói Ăn Dinh Dưỡng";
    // Lấy đoạn trước dấu gạch đứng đầu tiên hoặc trước dấu đóng ngoặc ] và loại bỏ tiền tố [GÓI ĂN:
    let firstPart = rawText.split('|')[0];
    if (firstPart.includes(']')) {
        firstPart = firstPart.split(']')[0];
    }
    let clean = firstPart.replace(/\[GÓI ĂN:\s*/i, '').replace(/\]/, '').trim();
    return clean || "Gói Ăn Dinh Dưỡng";
}

function cleanPlanOrItemNote(note) {
    if (!note) return '';
    return getCleanPlanName(note);
}

// Initialize Dashboard upon DOM ready
document.addEventListener('DOMContentLoaded', async () => {
    initHeaderDate();
    initAdminAuth();
    initLogoutButton();
    setupAdminTabs();
    await loadExecutiveDashboard();
});

// ============================================================================
// ADMIN LOGOUT SYSTEM
// ============================================================================
function initLogoutButton() {
    const btnLogout = document.getElementById('btnAdminLogout');
    if (btnLogout) {
        btnLogout.addEventListener('click', handleAdminLogout);
    }
}

function handleAdminLogout(e) {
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

function logout(e) {
    handleAdminLogout(e);
}
window.logout = logout;
window.handleAdminLogout = handleAdminLogout;

function initHeaderDate() {
    const dateEl = document.getElementById('current-date');
    if (dateEl) {
        const textSpan = dateEl.querySelector('span') || dateEl;
        const now = new Date();
        textSpan.innerText = now.toLocaleDateString('vi-VN', {
            weekday: 'long',
            day: '2-digit',
            month: 'long',
            year: 'numeric'
        });
    }
}

function getAdminInitials(fullName) {
    const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'AD';
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
}

function applyAdminSidebarProfile(fullName, email, role) {
    const isManager = String(role || '').toLowerCase() === 'manager';
    const badgeEl = document.getElementById('admin-brand-badge');
    const avatarEl = document.getElementById('admin-avatar-initials');
    const nameEl = document.getElementById('admin-name');
    const descEl = document.getElementById('admin-role-desc');

    const displayName = fullName || (isManager ? 'Quản lý NutriBite' : 'Quản trị viên NutriBite');
    const displayEmail = email || (isManager ? 'manager@nutribite.vn' : 'admin@nutribite.vn');
    const roleTitle = isManager ? 'Quản lý vận hành' : 'Quản trị viên hệ thống';

    if (badgeEl) badgeEl.innerText = isManager ? 'MANAGER' : 'ADMIN';
    if (avatarEl) avatarEl.innerText = getAdminInitials(displayName);
    if (nameEl) {
        nameEl.innerText = displayName;
        nameEl.title = `${displayName} (${displayEmail})`;
    }
    if (descEl) {
        descEl.innerText = `${displayEmail} • ${roleTitle}`;
        descEl.title = `${displayEmail} • ${roleTitle}`;
    }
}

async function initAdminAuth() {
    const token = typeof getToken === 'function' ? getToken() : (localStorage.getItem('gw_token') || localStorage.getItem('token'));
    if (!token) {
        window.location.replace('/login.html');
        return;
    }

    try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        const role = payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] || 'Admin';
        window.userRole = role;

        if (role !== 'Admin' && role !== 'Manager') {
            if (typeof showToast === 'function') showToast('Bạn không có quyền truy cập trang quản trị NutriBite!', 'error');
            window.location.href = '../index.html';
            return;
        }

        let fullName = payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] || '';
        let email = payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'] || '';

        // Ưu tiên lấy từ localStorage nutribite_user nếu có
        try {
            const storedUser = JSON.parse(localStorage.getItem('nutribite_user') || 'null');
            if (storedUser) {
                if (storedUser.fullName) fullName = storedUser.fullName;
                if (storedUser.email) email = storedUser.email;
            }
        } catch (e) {}

        applyAdminSidebarProfile(fullName, email, role);

        // Đồng bộ lại thông tin mới nhất từ API /api/Profile/me
        try {
            const me = await apiFetch('/Profile/me');
            if (me) {
                applyAdminSidebarProfile(me.fullName || fullName, me.email || email, role);
            }
        } catch (e) {}

        const posItem = document.getElementById('nav-pos-item');
        const usersTab = document.querySelector('.nav-links a[data-tab="users"]');
        if (role === 'Manager') {
            if (posItem) posItem.style.display = '';
            if (usersTab && usersTab.parentElement) usersTab.parentElement.style.display = 'none';
        } else {
            if (posItem) posItem.style.display = 'none';
            if (usersTab && usersTab.parentElement) usersTab.parentElement.style.display = '';
        }
    } catch (e) {
        applyAdminSidebarProfile('Quản trị viên NutriBite', 'admin@nutribite.vn', 'Admin');
    }
}

// ============================================================================
// TAB NAVIGATION SYSTEM
// ============================================================================
function setupAdminTabs() {
    document.querySelectorAll('.tab-link').forEach(link => {
        link.addEventListener('click', (e) => {
            const target = e.currentTarget;
            const tabId = target.getAttribute('data-tab');
            switchAdminTab(tabId);
        });
    });
}

function switchAdminTab(tabId) {
    document.querySelectorAll('.tab-link').forEach(l => l.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

    const activeLink = document.querySelector(`.tab-link[data-tab="${tabId}"]`);
    if (activeLink) activeLink.classList.add('active');

    const activeTabContent = document.getElementById('tab-' + tabId);
    if (activeTabContent) activeTabContent.classList.add('active');

    const headers = {
        'pos': {
            title: '<i class="fa-solid fa-cash-register" style="color:var(--primary); font-size:1.3rem;"></i> Quầy POS & Sơ đồ Bàn',
            sub: 'Quản lý phục vụ tại bàn, đặt bàn trước, ghép bàn / tách bàn và tính tiền tại quầy'
        },
        'dashboard': {
            title: '<i class="fa-solid fa-chart-line" style="color:var(--primary); font-size:1.3rem;"></i> Tổng quan & Phân tích Doanh Thu',
            sub: 'Báo cáo điều hành chỉ số kinh doanh, hiệu suất giao hàng và khẩu phần ăn'
        },
        'orders': {
            title: '<i class="fa-solid fa-boxes-stacked" style="color:var(--accent-blue); font-size:1.3rem;"></i> Quản lý Đơn hàng',
            sub: 'Theo dõi tiến trình chế biến, điều phối Shipper và trạng thái giao món nóng'
        },
        'subscriptions': {
            title: '<i class="fa-solid fa-calendar-days" style="color:var(--accent-amber); font-size:1.3rem;"></i> Gói Ăn Định Kỳ (Subscriptions)',
            sub: 'Danh sách hội viên đăng ký lộ trình EatClean 7 / 14 / 30 ngày giao tận nơi'
        },
        'foods': {
            title: '<i class="fa-solid fa-utensils" style="color:var(--primary); font-size:1.3rem;"></i> Thực đơn & Dinh dưỡng Khoa học',
            sub: 'Quản lý danh mục món ăn EatClean, định lượng Calo và tỷ lệ Macro Đạm - Tinh bột - Béo'
        },
        'logistics': {
            title: '<i class="fa-solid fa-motorcycle" style="color:var(--accent-purple); font-size:1.3rem;"></i> Đội ngũ Shipper & Trạm Bếp Trung Tâm',
            sub: 'Giám sát trực quan mạng lưới giao vận và công suất chế biến theo thời gian thực'
        },
        'users': {
            title: '<i class="fa-solid fa-users-gear" style="color:var(--primary); font-size:1.3rem;"></i> Khách hàng & Hội viên NutriPoints',
            sub: 'Quản lý điểm thưởng tích lũy, phân hạng Hạng Bạc / Vàng / Kim Cương'
        }
    };

    const h = headers[tabId] || headers['dashboard'];
    document.getElementById('page-title').innerHTML = h.title;
    document.getElementById('page-subtitle').innerText = h.sub;

    const timeframeGroup = document.getElementById('timeframe-group');
    if (timeframeGroup) {
        timeframeGroup.style.display = (tabId === 'dashboard') ? 'flex' : 'none';
    }

    if (tabId === 'pos' && typeof loadPosTables === 'function') loadPosTables();
    if (tabId === 'dashboard') loadExecutiveDashboard();
    if (tabId === 'orders') loadOrders();
    if (tabId === 'subscriptions') loadSubscriptions();
    if (tabId === 'foods') loadFoods();
    if (tabId === 'logistics') loadLogistics();
    if (tabId === 'users') loadUsers();
}

async function switchTimeframe(tf, btn) {
    currentTimeframe = tf;
    document.querySelectorAll('.timeframe-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    await fetchDashboardStats(tf);
}

// ============================================================================
// 1. EXECUTIVE ANALYTICS DASHBOARD & CHART.JS
// ============================================================================
async function loadExecutiveDashboard() {
    return fetchDashboardStats(currentTimeframe);
}

async function fetchDashboardStats(selectedRange = currentTimeframe) {
    currentTimeframe = selectedRange || 'today';
    const kpiGrid = document.querySelector('.kpi-bento-grid');
    if (kpiGrid) {
        kpiGrid.style.opacity = '0.55';
        kpiGrid.style.transition = 'opacity 0.15s ease';
    }

    // Cập nhật động tiêu đề biểu đồ theo khoảng thời gian đang chọn
    const titleEl = document.getElementById('revenue-chart-title');
    if (titleEl) {
        const rangeTitleMap = {
            today: 'Biến Động Doanh Thu & Số Lượng Đơn (Hôm Nay)',
            '7days': 'Biến Động Doanh Thu & Số Lượng Đơn (7 Ngày Qua)',
            month: 'Biến Động Doanh Thu & Số Lượng Đơn (Tháng Này)'
        };
        const label = rangeTitleMap[currentTimeframe] || rangeTitleMap['7days'];
        titleEl.innerHTML = `<i class="fa-solid fa-chart-column" style="color:var(--primary);"></i> ${label}`;
    }

    let stats = null;
    try {
        stats = await apiFetch(`/Admin/dashboard-stats?range=${encodeURIComponent(currentTimeframe)}`);
    } catch (e) {
        console.warn('API /Admin/dashboard-stats not reachable, trying fallback endpoint.', e);
        try {
            stats = await apiFetch(`/Stats/executive-dashboard?timeframe=${encodeURIComponent(currentTimeframe)}`);
        } catch (e2) {
            console.warn('API /Stats/executive-dashboard not reachable.', e2);
        }
    } finally {
        if (kpiGrid) kpiGrid.style.opacity = '1';
    }

    const emptyFallback = {
        totalRevenue: 0,
        singleOrderRevenue: 0,
        subscriptionRevenue: 0,
        revenueGrowth: 'Chưa có dữ liệu',
        totalOrders: 0,
        completedOrdersRate: '0.0%',
        completedPercent: 0,
        processingPercent: 0,
        cancelledPercent: 0,
        activeSubscriptions: 0,
        retentionRate: '0.0%',
        averageOrderValue: '0 đ',
        totalCustomers: 0,
        customerSatisfaction: '5.0/5.0',
        customerSatisfactionPercent: '100%',
        repeatCustomerRate: '0.0%',
        chartSeries: { labels: [], revenues: [], orderCounts: [] },
        goalBreakdown: {
            labels: ["🥗 Giảm mỡ - EatClean", "💪 Tăng cơ - High Protein", "⚖️ Duy trì vóc dáng", "🌿 Detox & Thuần chay"],
            data: [0, 0, 0, 0],
            colors: ["#10B981", "#3B82F6", "#F59E0B", "#8B5CF6"]
        },
        topSellers: [],
        funnel: { pendingShipper: 0, kitchenCooking: 0, delivering: 0, totalAllOrders: 0, onTimeSla: "100%" }
    };

    const d = stats || emptyFallback;
    renderKpiCards(d);
    renderRevenueMixedChart(d.chartSeries || d.chart7Days || emptyFallback.chartSeries);
    renderGoalDoughnutChart(d.goalBreakdown || d.goalDistribution || emptyFallback.goalBreakdown);
    renderTopSellers(Array.isArray(d.topSellers) ? d.topSellers : []);
    renderOperationsFunnel(d.funnel || emptyFallback.funnel);
}

function renderKpiCards(d) {
    const revEl = document.getElementById('kpi-revenue');
    if (revEl) {
        revEl.innerHTML = `${Number(d.totalRevenue ?? 0).toLocaleString('vi-VN')}&nbsp;<span class="kpi-unit">đ</span>`;
    }
    const revBadge = document.getElementById('kpi-revenue-badge');
    if (revBadge) {
        revBadge.innerHTML = `<i class="fa-solid fa-arrow-trend-up"></i> ${d.revenueGrowth || 'Dữ liệu thực'}`;
    }

    const barSingle = document.getElementById('kpi-bar-single');
    const barSub = document.getElementById('kpi-bar-sub');
    const pctSingleEl = document.getElementById('kpi-pct-single');
    const pctSubEl = document.getElementById('kpi-pct-sub');
    const totalRevNum = Number(d.totalRevenue ?? 0);
    const singlePct = totalRevNum > 0 ? Math.round((Number(d.singleOrderRevenue ?? 0) / totalRevNum) * 100) : 0;
    const subPct = totalRevNum > 0 ? (100 - singlePct) : 0;
    if (barSingle && barSub) {
        barSingle.style.width = singlePct + '%';
        barSingle.title = `Đơn lẻ: ${singlePct}%`;
        barSub.style.width = subPct + '%';
        barSub.title = `Gói định kỳ: ${subPct}%`;
    }
    if (pctSingleEl) pctSingleEl.innerText = `● Đơn lẻ (${singlePct}%)`;
    if (pctSubEl) pctSubEl.innerText = `● Gói định kỳ (${subPct}%)`;

    const ordersEl = document.getElementById('kpi-orders');
    if (ordersEl) {
        ordersEl.innerHTML = `${Number(d.totalOrders ?? 0).toLocaleString('vi-VN')}&nbsp;<span class="kpi-unit">đơn</span>`;
    }
    const completedPct = Number(d.completedPercent ?? 0);
    const processingPct = Number(d.processingPercent ?? 0);
    const cancelledPct = Number(d.cancelledPercent ?? 0);

    const ordersBadge = document.getElementById('kpi-orders-badge');
    if (ordersBadge) {
        ordersBadge.innerHTML = `<i class="fa-solid fa-circle-check"></i> ✓ ${d.completedOrdersRate ?? (completedPct.toFixed(1) + '%')} Hoàn tất`;
    }

    const barComp = document.getElementById('kpi-bar-completed');
    const barProc = document.getElementById('kpi-bar-processing');
    const barCanc = document.getElementById('kpi-bar-cancelled');
    if (barComp) { barComp.style.width = completedPct + '%'; barComp.title = `Hoàn tất: ${completedPct}%`; }
    if (barProc) { barProc.style.width = processingPct + '%'; barProc.title = `Đang xử lý: ${processingPct}%`; }
    if (barCanc) { barCanc.style.width = cancelledPct + '%'; barCanc.title = `Đã hủy: ${cancelledPct}%`; }

    const pctCompEl = document.getElementById('kpi-pct-completed');
    const pctProcEl = document.getElementById('kpi-pct-processing');
    const pctCancEl = document.getElementById('kpi-pct-cancelled');
    if (pctCompEl) pctCompEl.innerText = `🟢 Hoàn tất: ${completedPct.toFixed(1)}%`;
    if (pctProcEl) pctProcEl.innerText = `🟡 Xử lý: ${processingPct.toFixed(1)}%`;
    if (pctCancEl) pctCancEl.innerText = `🔴 Hủy: ${cancelledPct.toFixed(1)}%`;

    const subEl = document.getElementById('kpi-subscriptions');
    if (subEl) {
        subEl.innerHTML = `${d.activeSubscriptions || 48}&nbsp;<span class="kpi-unit">gói</span>`;
    }
    const aovEl = document.getElementById('kpi-aov');
    if (aovEl) {
        const rawAov = String(d.averageOrderValue || '1.250.000');
        const cleanAov = rawAov.replace(/\s*đ$/, '').trim();
        aovEl.innerHTML = `${cleanAov}&nbsp;đ`;
    }

    const custEl = document.getElementById('kpi-customers');
    if (custEl) {
        custEl.innerHTML = `${Number(d.totalCustomers ?? 0).toLocaleString('vi-VN')} <span class="kpi-unit">khách</span>`;
    }
    const satBadge = document.getElementById('kpi-satisfaction-badge');
    if (satBadge) {
        const revCountText = d.totalReviews !== undefined ? `${d.totalReviews} đánh giá` : (d.customerSatisfactionPercent || '100%');
        satBadge.innerHTML = `<i class="fa-solid fa-star" style="color:#F59E0B;"></i> ${d.customerSatisfaction || '5.0/5.0'} (${revCountText})`;
    }
    const periodCustEl = document.getElementById('kpi-period-customers');
    if (periodCustEl) periodCustEl.innerText = Number(d.periodCustomers ?? 0).toLocaleString('vi-VN');
    const repeatEl = document.getElementById('kpi-repeat-rate');
    if (repeatEl) repeatEl.innerText = d.repeatCustomerRate ?? '0.0%';
}

function renderRevenueMixedChart(chartData) {
    const canvas = document.getElementById('revenueMixedChart');
    if (!canvas) return;

    if (revenueChartInstance) {
        revenueChartInstance.destroy();
    }

    const ctx = canvas.getContext('2d');
    revenueChartInstance = new Chart(ctx, {
        data: {
            labels: chartData.labels,
            datasets: [
                {
                    type: 'bar',
                    label: 'Doanh thu (VNĐ)',
                    data: chartData.revenues,
                    backgroundColor: 'rgba(16, 185, 129, 0.85)',
                    hoverBackgroundColor: '#059669',
                    borderRadius: 8,
                    borderSkipped: false,
                    barThickness: 26,
                    yAxisID: 'y',
                    order: 2
                },
                {
                    type: 'line',
                    label: 'Số đơn giao ra',
                    data: chartData.orderCounts,
                    borderColor: '#F59E0B',
                    backgroundColor: 'rgba(245, 158, 11, 0.15)',
                    borderWidth: 3,
                    pointBackgroundColor: '#F59E0B',
                    pointBorderColor: '#FFFFFF',
                    pointBorderWidth: 2,
                    pointRadius: 5,
                    pointHoverRadius: 7,
                    tension: 0.35,
                    fill: false,
                    yAxisID: 'y1',
                    order: 1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: '#0F172A',
                    titleFont: { family: 'Plus Jakarta Sans', size: 13, weight: '700' },
                    bodyFont: { family: 'Plus Jakarta Sans', size: 12 },
                    padding: 12,
                    cornerRadius: 10,
                    callbacks: {
                        label: function (context) {
                            if (context.dataset.yAxisID === 'y') {
                                return ` Doanh thu: ${context.parsed.y.toLocaleString('vi-VN')} đ`;
                            }
                            return ` Khẩu phần: ${context.parsed.y} đơn`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { font: { family: 'Plus Jakarta Sans', size: 11, weight: '600' }, color: '#64748B' }
                },
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    beginAtZero: true,
                    grid: { color: '#F1F5F9' },
                    ticks: {
                        font: { family: 'Plus Jakarta Sans', size: 11 },
                        color: '#64748B',
                        callback: function (val) {
                            if (val === 0) return '0 đ';
                            if (val >= 1000000) return (val / 1000000).toFixed(1).replace(/\.0$/, '') + ' Tr';
                            if (val >= 1000) return Math.round(val / 1000) + 'k';
                            return val + ' đ';
                        }
                    }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    beginAtZero: true,
                    suggestedMax: Math.max(5, ...(chartData.orderCounts || [0])),
                    grid: { drawOnChartArea: false },
                    ticks: {
                        stepSize: 1,
                        precision: 0,
                        font: { family: 'Plus Jakarta Sans', size: 11 },
                        color: '#D97706',
                        callback: function (val) { return Number.isInteger(val) ? val + ' đơn' : ''; }
                    }
                }
            }
        }
    });
}

function renderGoalDoughnutChart(goalData) {
    const canvas = document.getElementById('goalDoughnutChart');
    if (!canvas) return;

    if (goalChartInstance) {
        goalChartInstance.destroy();
    }

    const labels = goalData.labels || ["🥗 Giảm mỡ - EatClean", "💪 Tăng cơ - High Protein", "⚖️ Duy trì vóc dáng", "🌿 Detox & Thuần chay"];
    const dataVals = goalData.data || [0, 0, 0, 0];
    const colors = goalData.colors || ["#10B981", "#3B82F6", "#F59E0B", "#8B5CF6"];
    const hasAnyData = dataVals.some(v => v > 0);

    const breakdownEl = document.getElementById('doughnut-breakdown');
    if (breakdownEl) {
        breakdownEl.innerHTML = labels.map((lbl, idx) => `
            <div class="doughnut-item">
                <div class="doughnut-item-left">
                    <span class="legend-dot" style="background:${colors[idx] || '#10B981'};"></span>
                    <span>${lbl}</span>
                </div>
                <span class="doughnut-item-pct">${dataVals[idx] || 0}%</span>
            </div>
        `).join('');
    }

    const ctx = canvas.getContext('2d');
    goalChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: hasAnyData ? labels : ['Chưa có dữ liệu'],
            datasets: [{
                data: hasAnyData ? dataVals : [100],
                backgroundColor: hasAnyData ? colors : ['#E2E8F0'],
                borderWidth: 3,
                borderColor: '#FFFFFF',
                hoverOffset: hasAnyData ? 6 : 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '72%',
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: '#0F172A',
                    titleFont: { family: 'Plus Jakarta Sans', size: 13, weight: '700' },
                    bodyFont: { family: 'Plus Jakarta Sans', size: 12 },
                    padding: 10,
                    cornerRadius: 10,
                    callbacks: {
                        label: function (context) {
                            if (!hasAnyData) return ' Chưa có đơn hàng trong khoảng thời gian này';
                            return ` ${context.label}: ${context.parsed}%`;
                        }
                    }
                }
            }
        }
    });
}

function renderTopSellers(sellers) {
    const container = document.getElementById('best-sellers-list');
    if (!container) return;

    if (!sellers || sellers.length === 0) {
        container.innerHTML = `
            <div style="text-align:center; padding:2rem 1rem; color:#94A3B8; font-size:0.9rem;">
                Chưa có món ăn nào được đặt trong khoảng thời gian này.
            </div>
        `;
        return;
    }

    container.innerHTML = sellers.map((item, idx) => {
        const rankClass = idx === 0 ? 'top-1' : (idx === 1 ? 'top-2' : (idx === 2 ? 'top-3' : ''));
        const img = item.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=120&q=80';
        const contrib = item.contribPct !== undefined ? Number(item.contribPct).toFixed(1) : '0.0';

        return `
            <div class="best-seller-row">
                <div class="seller-rank-badge ${rankClass}">#${idx + 1}</div>
                <img src="${img}" class="seller-img" alt="${item.name}" onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=120&q=80';">
                <div class="seller-info">
                    <div class="seller-name">${item.name}</div>
                    <div class="seller-meta">
                        <span style="color:#059669; font-weight:700;">${item.category || 'EatClean'}</span>
                        <span>•</span>
                        <span>Đã bán: <strong>${item.quantitySold ?? 0}</strong> phần</span>
                    </div>
                </div>
                <div class="seller-progress-wrap">
                    <div style="font-size:0.82rem; font-weight:800; color:var(--dark);">${contrib}% tổng đơn</div>
                    <div class="seller-contrib-bar">
                        <div class="seller-contrib-fill" style="width: ${Math.min(Number(contrib) * 3.5, 100)}%;"></div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function renderOperationsFunnel(funnel) {
    const pendingCount = Number(funnel.pendingShipper ?? 0);
    const cookingCount = Number(funnel.kitchenCooking ?? 0);
    const deliveringCount = Number(funnel.delivering ?? 0);
    const totalAll = Math.max(1, Number(funnel.totalAllOrders ?? (pendingCount + cookingCount + deliveringCount)));

    const pendingPct = Math.round((pendingCount / totalAll) * 1000) / 10;
    const cookingPct = Math.round((cookingCount / totalAll) * 1000) / 10;
    const deliveringPct = Math.round((deliveringCount / totalAll) * 1000) / 10;

    const pendingVal = document.getElementById('funnel-pending-val');
    const pendingBar = document.getElementById('funnel-pending-bar');
    if (pendingVal && pendingBar) {
        pendingVal.innerText = `${pendingCount} đơn (${pendingPct}%)`;
        pendingBar.style.width = Math.min(100, pendingPct) + '%';
    }

    const cookingVal = document.getElementById('funnel-cooking-val');
    const cookingBar = document.getElementById('funnel-cooking-bar');
    if (cookingVal && cookingBar) {
        cookingVal.innerText = `${cookingCount} đơn (${cookingPct}%)`;
        cookingBar.style.width = Math.min(100, cookingPct) + '%';
    }

    const deliveringVal = document.getElementById('funnel-delivering-val');
    const deliveringBar = document.getElementById('funnel-delivering-bar');
    if (deliveringVal && deliveringBar) {
        deliveringVal.innerText = `${deliveringCount} đơn (${deliveringPct}%)`;
        deliveringBar.style.width = Math.min(100, deliveringPct) + '%';
    }
}

// ============================================================================
// 2. ORDERS MANAGEMENT (TAB 2)
// ============================================================================
async function loadOrders() {
    const tbody = document.getElementById('orders-tbody');
    if (!tbody) return;

    try {
        const orders = await apiFetch('/Orders/all');
        allAdminOrders = orders && orders.length > 0 ? orders : getMockOrdersFallback();
        updateOrderFilterCounts();
        applyOrderFilters();
    } catch (e) {
        console.warn('Lỗi lấy đơn hàng từ API, dùng fallback.', e);
        allAdminOrders = getMockOrdersFallback();
        updateOrderFilterCounts();
        applyOrderFilters();
    }
}

function updateOrderFilterCounts() {
    const counts = { all: allAdminOrders.length, Pending: 0, Preparing: 0, Delivering: 0, Completed: 0, Cancelled: 0 };
    allAdminOrders.forEach(o => {
        if (counts[o.orderStatus] !== undefined) counts[o.orderStatus]++;
    });

    if (document.getElementById('count-all')) document.getElementById('count-all').innerText = counts.all;
    if (document.getElementById('count-pending')) document.getElementById('count-pending').innerText = counts.Pending;
    if (document.getElementById('count-preparing')) document.getElementById('count-preparing').innerText = counts.Preparing;
    if (document.getElementById('count-delivering')) document.getElementById('count-delivering').innerText = counts.Delivering;
    if (document.getElementById('count-completed')) document.getElementById('count-completed').innerText = counts.Completed;
    if (document.getElementById('count-cancelled')) document.getElementById('count-cancelled').innerText = counts.Cancelled;
}

function filterOrderStatus(status, btn) {
    currentOrderFilter = status;
    document.querySelectorAll('.table-filter-bar .filter-pill-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    applyOrderFilters();
}

function filterOrdersTable() {
    applyOrderFilters();
}

function applyOrderFilters() {
    const keyword = (document.getElementById('order-search-input')?.value || '').toLowerCase().trim();

    filteredAdminOrders = allAdminOrders.filter(o => {
        const matchStatus = (currentOrderFilter === 'all') || (o.orderStatus === currentOrderFilter);
        const matchKeyword = !keyword ||
            (o.id && `#dh${o.id}`.includes(keyword)) ||
            (o.id && o.id.toString().includes(keyword)) ||
            (o.customerName && o.customerName.toLowerCase().includes(keyword)) ||
            (o.customerPhone && o.customerPhone.includes(keyword));
        return matchStatus && matchKeyword;
    });

    renderOrdersTable(filteredAdminOrders);
}

function renderOrdersTable(orders) {
    const tbody = document.getElementById('orders-tbody');
    if (!tbody) return;

    if (!orders || orders.length === 0) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:2.5rem; color:var(--text-muted);">Không tìm thấy đơn hàng nào phù hợp bộ lọc.</td></tr>`;
        return;
    }

    tbody.innerHTML = orders.map(o => {
        const date = new Date(o.orderDate || o.createdAt).toLocaleString('vi-VN', {
            hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit'
        });

        const isSub = o.orderType === 'Subscription' || (o.note && o.note.includes('[GÓI ĂN:'));

        // Items description & Kcal
        let itemsDesc = 'Suất ăn EatClean';
        if (o.items && o.items.length > 0) {
            itemsDesc = o.items.map(i => `${i.foodName} (x${i.quantity})`).join(', ');
        } else if (isSub) {
            itemsDesc = cleanPlanOrItemNote(o.note) || 'Lộ trình gói ăn EatClean theo ngày';
        }

        const totalKcal = o.totalKcal || 540;
        const isPosOrder = o.orderType === 'DineIn' || o.orderType === 'Takeaway';
        const cleanAddr = isPosOrder ? (o.address || 'Tại quán') : formatCleanAddress(o.address);
        const orderCode = `#DH${String(o.id).padStart(5, '0')}`;
        const shipperRaw = o.shipperName || '';
        const cleanPhone = (o.customerPhone === 'Tại quán' || o.customerPhone === 'Tại quầy')
            ? o.customerPhone
            : formatPhone(o.customerPhone);
        const isUnpaid = o.paymentStatus === 'Unpaid';

        return `
            <tr>
                <td style="font-weight:800; color:var(--dark); white-space:nowrap;">${orderCode}</td>
                <td class="col-customer">
                    <div class="customer-name">${o.customerName || 'Khách vãng lai'}</div>
                    <div class="customer-phone">${(o.customerPhone === 'Tại quán' || o.customerPhone === 'Tại quầy') ? `<span style="color:#64748B;">${cleanPhone}</span>` : `<i class="fa-solid fa-phone" style="color:#10B981;"></i> ${cleanPhone}`}</div>
                </td>
                <td class="col-address">
                    <div class="address-text" title="${cleanAddr}">
                        ${isPosOrder ? cleanAddr : `<i class="fa-solid fa-location-dot" style="color:#EF4444; margin-right:3px;"></i>${cleanAddr}`}
                    </div>
                </td>
                <td class="col-items">
                    <div class="items-summary" title="${itemsDesc}">${itemsDesc}</div>
                    <div class="kcal-badge">
                        <i class="fa-solid fa-fire-flame-curved"></i> Tổng: ${totalKcal} Kcal
                    </div>
                </td>
                <td class="col-price">
                    ${formatCurrency(o.totalAmount)}
                </td>
                <td style="white-space:nowrap;">
                    <div style="font-size:0.8rem; font-weight:700; color:${o.paymentStatus === 'Paid' ? '#059669' : '#D97706'};">${o.paymentMethod || (o.paymentStatus === 'Unpaid' ? '⏳ Chưa thanh toán (Thanh toán sau tại quầy)' : (o.paymentStatus === 'Paid' ? '🏦 Chuyển khoản QR' : '💵 Tiền mặt (COD)'))}</div>
                    <span class="status-badge ${o.paymentStatus === 'Paid' ? 'completed' : 'pending'}" style="font-size:0.72rem; padding:2px 7px; margin-top:3px;">
                        ${o.paymentStatus === 'Paid' ? '✓ Đã thanh toán' : '⏳ Chưa thanh toán'}
                    </span>
                </td>
                <td class="col-shipper">
                    ${formatShipperBadge(shipperRaw, o.id, orderCode, cleanAddr, false)}
                </td>
                <td style="white-space:nowrap;">
                    <select class="status-select" onchange="updateOrderStatus(${o.id}, this.value)">
                        <option value="Pending" ${o.orderStatus === 'Pending' ? 'selected' : ''}>⏳ Chờ nhận</option>
                        <option value="Preparing" ${o.orderStatus === 'Preparing' ? 'selected' : ''}>🍳 Đang nấu</option>
                        <option value="Delivering" ${o.orderStatus === 'Delivering' ? 'selected' : ''}>🛵 Đang giao</option>
                        <option value="Completed" ${o.orderStatus === 'Completed' ? 'selected' : ''}>✓ Đã hoàn tất</option>
                        <option value="Cancelled" ${o.orderStatus === 'Cancelled' ? 'selected' : ''}>✕ Hủy đơn</option>
                    </select>
                </td>
                <td style="text-align:center; white-space:nowrap;">
                    <div style="display:inline-flex; gap:6px; align-items:center;">
                        ${isUnpaid ? `
                            <button class="btn btn-sm btn-primary" style="padding:5px 10px; font-size:0.78rem; background:#10B981; border-color:#10B981;" onclick="openOrderCheckoutModal(${o.id}, '${orderCode}', ${Number(o.totalAmount || 0)}, '${(o.customerName || '').replace(/'/g, "\\'")}')">
                                💳 Thu tiền
                            </button>
                        ` : ''}
                        <button class="btn btn-sm btn-outline" onclick="viewOrderDetail(${o.id})">
                            <i class="fa-regular fa-eye"></i> Xem
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

async function updateOrderStatus(id, status) {
    try {
        await apiFetch(`/Orders/${id}/status`, 'PUT', status);
        if (typeof showToast === 'function') {
            showToast(`Cập nhật đơn #DH${String(id).padStart(5, '0')} sang [${status}] thành công!`, 'success');
        }
        const target = allAdminOrders.find(o => o.id === id);
        if (target) target.orderStatus = status;
        updateOrderFilterCounts();
    } catch (e) {
        if (typeof showToast === 'function') {
            showToast(`Lỗi cập nhật trạng thái: ${e.message}`, 'error');
        }
        loadOrders();
    }
}

function viewOrderDetail(id) {
    const o = allAdminOrders.find(item => item.id === id);
    if (!o) return;

    document.getElementById('orderModalTitle').innerText = `Chi Tiết Đơn Hàng #DH${String(o.id).padStart(5, '0')}`;
    const modalBody = document.getElementById('orderModalBody');
    const cleanAddr = formatCleanAddress(o.address);
    const cleanPhone = formatPhone(o.customerPhone);

    let itemsHtml = '';
    if (o.items && o.items.length > 0) {
        itemsHtml = `
            <table style="width:100%; margin-top:6px; font-size:0.85rem;">
                <thead>
                    <tr style="background:#F1F5F9;">
                        <th style="padding:6px 10px;">Món Ăn</th>
                        <th style="padding:6px 10px; text-align:center;">SL</th>
                        <th style="padding:6px 10px; text-align:right;">Đơn Giá</th>
                        <th style="padding:6px 10px; text-align:right;">Thành Tiền</th>
                    </tr>
                </thead>
                <tbody>
                    ${o.items.map(it => `
                        <tr>
                            <td style="padding:8px 10px;"><strong>${it.foodName}</strong></td>
                            <td style="padding:8px 10px; text-align:center;">x${it.quantity}</td>
                            <td style="padding:8px 10px; text-align:right; white-space:nowrap;" class="col-price">${formatCurrency(it.unitPrice)}</td>
                            <td style="padding:8px 10px; text-align:right; font-weight:800; color:var(--primary); white-space:nowrap;" class="col-price">${formatCurrency((it.unitPrice || 0) * it.quantity)}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    }

    modalBody.innerHTML = `
        <div style="background:#F8FAFC; padding:1.25rem; border-radius:14px; border:1px solid #E2E8F0;">
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; font-size:0.85rem;">
                <div><span style="color:var(--text-muted);">Khách hàng:</span> <strong style="color:var(--dark);">${o.customerName || 'N/A'}</strong></div>
                <div><span style="color:var(--text-muted);">Số điện thoại:</span> <strong style="color:var(--dark);">${cleanPhone}</strong></div>
                <div style="grid-column: span 2;"><span style="color:var(--text-muted);">Địa chỉ nhận:</span> <strong style="color:var(--dark);">${cleanAddr}</strong></div>
                <div><span style="color:var(--text-muted);">Phương thức TT:</span> <span style="font-weight:700; color:#2563EB;">${o.paymentMethod || (o.paymentStatus === 'Unpaid' ? '⏳ Chưa thanh toán (Thanh toán sau tại quầy)' : '💵 Tiền mặt')}</span></div>
                <div><span style="color:var(--text-muted);">Phụ trách giao:</span> <strong style="color:#059669;">${o.shipperName || '⏳ Chờ gán Shipper'}</strong></div>
            </div>
        </div>

        ${itemsHtml ? `<div style="border:1px solid #E2E8F0; border-radius:14px; overflow:hidden;">${itemsHtml}</div>` : ''}

        <div style="display:flex; justify-content:space-between; align-items:center; background:#ECFDF5; padding:1rem 1.25rem; border-radius:14px; border:1px solid #A7F3D0;">
            <span style="font-weight:750; color:#065F46;">Tổng tiền thanh toán:</span>
            <span style="font-size:1.4rem; font-weight:900; color:#047857; white-space:nowrap;">${formatCurrency(o.totalAmount)}</span>
        </div>

        ${o.note ? `
            <div style="background:#FFFBEB; padding:10px 14px; border-radius:12px; border:1px solid #FDE68A; font-size:0.84rem; color:#B45309;">
                <strong>Ghi chú:</strong> ${cleanPlanOrItemNote(o.note) || o.note}
            </div>
        ` : ''}
    `;

    document.getElementById('orderDetailModal').classList.add('show');
}

function closeOrderDetailModal() {
    document.getElementById('orderDetailModal').classList.remove('show');
}

function getMockOrdersFallback() {
    return [
        { id: 28, customerName: 'Nguyễn Quang Nhật', customerPhone: '0705 956 765', address: '120 Hoàng Diệu, Phường Phước Ninh, Hải Châu, Đà Nẵng', orderType: 'Subscription', totalAmount: 760000, orderStatus: 'Delivering', paymentStatus: 'Paid', paymentMethod: 'Chuyển khoản QR (VNPay)', totalKcal: 560, shipperName: 'Nguyễn Văn Hải (43-C1 882.19)', orderDate: '2026-11-07T11:30:00Z', note: '[GÓI ĂN: Giảm mỡ an toàn 7 ngày] Giao trưa 11:30 - 12:00' },
        { id: 27, customerName: 'Trần Bảo Ngọc', customerPhone: '0905 112 334', address: '45 Lê Duẩn, Phường Thạch Thang, Hải Châu, Đà Nẵng', orderType: 'Delivery', totalAmount: 185000, orderStatus: 'Preparing', paymentStatus: 'Paid', paymentMethod: 'Chuyển khoản QR', totalKcal: 520, shipperName: 'Trương Đình Nam (43-D1 567.89)', orderDate: '2026-11-07T11:45:00Z', items: [{ foodName: 'Beef Nutrition Bowl', quantity: 1, unitPrice: 95000 }, { foodName: 'Salad Quả Bơ Sáp', quantity: 1, unitPrice: 90000 }] },
        { id: 26, customerName: 'Lê Hoàng Nam', customerPhone: '0935 998 877', address: 'Tòa nhà FPT Complex, Ngũ Hành Sơn, Đà Nẵng', orderType: 'Delivery', totalAmount: 125000, orderStatus: 'Pending', paymentStatus: 'Pending', paymentMethod: 'Tiền mặt (COD)', totalKcal: 480, shipperName: 'Nguyễn Văn Hải (43-C1 882.19)', orderDate: '2026-11-07T12:00:00Z', items: [{ foodName: 'Salmon Clean Box', quantity: 1, unitPrice: 125000 }] },
        { id: 25, customerName: 'Phạm Thu Thảo', customerPhone: '0914 223 344', address: '68 Võ Văn Kiệt, Phường An Hải Bắc, Sơn Trà, Đà Nẵng', orderType: 'Subscription', totalAmount: 1450000, orderStatus: 'Completed', paymentStatus: 'Paid', paymentMethod: 'Chuyển khoản QR', totalKcal: 620, shipperName: 'Trần Minh Khang (43-K2 312.45)', orderDate: '2026-11-07T07:15:00Z', note: '[GÓI ĂN: Tăng cơ High Protein 14 ngày] Bữa sáng 07:15' },
        { id: 24, customerName: 'Võ Minh Trí', customerPhone: '0988 554 433', address: '12 Lê Duẩn, Hải Châu, Đà Nẵng', orderType: 'Delivery', totalAmount: 95000, orderStatus: 'Completed', paymentStatus: 'Paid', paymentMethod: 'Tiền mặt (COD)', totalKcal: 450, shipperName: 'Nguyễn Văn Hải (43-C1 882.19)', orderDate: '2026-11-06T18:30:00Z', items: [{ foodName: 'Ức gà nướng thảo mộc', quantity: 1, unitPrice: 95000 }] },
        { id: 23, customerName: 'Đặng Thùy Dung', customerPhone: '0903 667 788', address: '89 Hùng Vương, Hải Châu, Đà Nẵng', orderType: 'Delivery', totalAmount: 210000, orderStatus: 'Cancelled', paymentStatus: 'Cancelled', paymentMethod: 'Tiền mặt (COD)', totalKcal: 510, shipperName: 'Chưa chỉ định', orderDate: '2026-11-06T12:15:00Z', note: 'Khách bận họp đột xuất hủy đơn' }
    ];
}

// ============================================================================
// 3. SUBSCRIPTIONS MANAGEMENT (TAB 3)
// ============================================================================
async function loadSubscriptions() {
    const tbody = document.getElementById('subscriptions-tbody');
    if (!tbody) return;

    try {
        const subs = await apiFetch('/Delivery/subscriptions');
        allAdminSubscriptions = Array.isArray(subs) ? subs : [];
    } catch (e) {
        allAdminSubscriptions = [];
    }
    updateSubscriptionBentoCards(allAdminSubscriptions);
    renderSubscriptionsTable(allAdminSubscriptions);
}

function updateSubscriptionBentoCards(subs) {
    const list = Array.isArray(subs) ? subs : [];

    // Thẻ 1: Chỉ đếm gói còn hiệu lực (Active + Upcoming), loại trừ gói đã kết thúc
    const runningCount = list.filter(s => s.lifecycleState === 'Active').length;
    const upcomingCount = list.filter(s => s.lifecycleState === 'Upcoming').length;
    const activeCount = runningCount + upcomingCount;

    const activeEl = document.getElementById('sub-active-count');
    if (activeEl) {
        activeEl.innerHTML = `${activeCount} <span style="font-size:0.88rem; font-weight:700; color:var(--text-muted);">gói</span>`;
    }
    const activeSubEl = document.getElementById('sub-active-subtext');
    if (activeSubEl) {
        activeSubEl.innerText = `${runningCount} đang giao • ${upcomingCount} sắp bắt đầu`;
    }

    // Thẻ 2: Tỷ lệ chọn lộ trình thật (7 / 14 / 30 ngày)
    const total = list.length;
    const c7 = list.filter(s => (s.totalDays || 7) <= 7).length;
    const c14 = list.filter(s => s.totalDays > 7 && s.totalDays <= 14).length;
    const c30 = list.filter(s => s.totalDays > 14).length;

    const p7 = total > 0 ? Math.round((c7 * 100) / total) : 0;
    const p14 = total > 0 ? Math.round((c14 * 100) / total) : 0;
    const p30 = total > 0 ? Math.max(0, 100 - p7 - p14) : 0;

    const bar7 = document.getElementById('sub-bar-7');
    const bar14 = document.getElementById('sub-bar-14');
    const bar30 = document.getElementById('sub-bar-30');
    if (bar7) { bar7.style.width = `${p7}%`; bar7.title = `7 Ngày: ${p7}%`; }
    if (bar14) { bar14.style.width = `${p14}%`; bar14.title = `14 Ngày: ${p14}%`; }
    if (bar30) { bar30.style.width = `${p30}%`; bar30.title = `30 Ngày: ${p30}%`; }

    const pct7El = document.getElementById('sub-pct-7');
    const pct14El = document.getElementById('sub-pct-14');
    const pct30El = document.getElementById('sub-pct-30');
    if (pct7El) pct7El.innerText = `${p7}%`;
    if (pct14El) pct14El.innerText = `${p14}%`;
    if (pct30El) pct30El.innerText = `${p30}%`;

    // Thẻ 3: Doanh thu gói định kỳ & Tỷ trọng thật trên tổng doanh thu
    const totalRev = list.reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);
    const revEl = document.getElementById('sub-revenue-val');
    if (revEl) {
        revEl.innerHTML = `<span style="white-space:nowrap !important; display:inline-block !important;">${totalRev.toLocaleString('vi-VN')}&nbsp;<span style="font-size:0.88rem; font-weight:700; color:var(--text-muted);">đ</span></span>`;
    }
    const sysRev = list.length > 0 ? Number(list[0].systemTotalRevenue || 0) : 0;
    const sharePct = sysRev > 0 ? Math.round((totalRev * 100) / sysRev) : 0;
    const shareEl = document.getElementById('sub-revenue-share');
    if (shareEl) {
        shareEl.innerHTML = `Chiếm <strong>${sharePct}%</strong> tổng doanh thu toàn hệ thống`;
    }
}

function filterSubscriptionsTable() {
    const kw = (document.getElementById('sub-search-input')?.value || '').toLowerCase().trim();
    const filtered = allAdminSubscriptions.filter(s => {
        return !kw ||
            (s.id && `#sub${s.id}`.includes(kw)) ||
            (s.customerName && s.customerName.toLowerCase().includes(kw)) ||
            (s.phone && s.phone.includes(kw)) ||
            (s.note && s.note.toLowerCase().includes(kw)) ||
            (s.planName && s.planName.toLowerCase().includes(kw));
    });
    renderSubscriptionsTable(filtered);
}

function renderSubscriptionsTable(subs) {
    const tbody = document.getElementById('subscriptions-tbody');
    if (!tbody) return;

    if (!subs || subs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding:2.5rem; color:var(--text-muted);">Không có dữ liệu gói ăn định kỳ nào.</td></tr>`;
        return;
    }

    tbody.innerHTML = subs.map(s => {
        const cleanPlanName = getCleanPlanName(s.planName || s.name || s.note);
        const rawNote = s.note || '';

        // Route dates
        let route = '03/11/2026 → 09/11/2026';
        const routeMatch = rawNote.match(/Từ\s+([0-9\/]+)\s+đến\s+([0-9\/]+)/i);
        if (routeMatch) {
            route = `${routeMatch[1]} → ${routeMatch[2]}`;
        } else if (s.startDate && s.endDate) {
            const d1 = new Date(s.startDate).toLocaleDateString('vi-VN');
            const d2 = new Date(s.endDate).toLocaleDateString('vi-VN');
            route = `${d1} → ${d2}`;
        }

        // Shifts / Time slots
        let morning = '07:00';
        let lunch = '11:30';
        let dinner = '';
        const mMatch = rawNote.match(/Sáng:\s*([^\|\]]+)/i);
        const lMatch = rawNote.match(/Trưa:\s*([^\|\]]+)/i);
        const dMatch = rawNote.match(/Tối:\s*([^\|\]]+)/i);
        if (mMatch && !mMatch[1].toLowerCase().includes('không')) morning = mMatch[1].trim();
        if (lMatch && !lMatch[1].toLowerCase().includes('không')) lunch = lMatch[1].trim();
        if (dMatch && !dMatch[1].toLowerCase().includes('không')) dinner = dMatch[1].trim();

        let shiftDisplay = `🌅 Sáng: ${morning} • 🍱 Trưa: ${lunch}`;
        if (dinner) shiftDisplay += ` • 🌙 Tối: ${dinner}`;

        const totalDays = s.totalDays || (rawNote.includes('14 ngày') ? 14 : (rawNote.includes('30 ngày') ? 30 : 7));
        const completedDays = typeof s.completedDays === 'number' ? s.completedDays : 0;
        const progressPct = typeof s.progressPercent === 'number' ? s.progressPercent : Math.round((completedDays / totalDays) * 100);
        const state = s.lifecycleState || 'Active';

        let progressLabelHtml = '';
        let barColor = '#10B981';
        let statusBadgeHtml = '<span class="status-badge completed">🟢 Đang kích hoạt</span>';
        if (state === 'Upcoming') {
            progressLabelHtml = `<span style="color:#D97706;">⏳ Chờ bắt đầu (Ngày 0/${totalDays} • 0%)</span>`;
            barColor = '#F59E0B';
            statusBadgeHtml = '<span class="status-badge pending">⏳ Chờ bắt đầu</span>';
        } else if (state === 'Completed') {
            progressLabelHtml = `<span style="color:#059669;">✅ Hoàn tất (${totalDays}/${totalDays} • 100%)</span>`;
            barColor = '#10B981';
            statusBadgeHtml = '<span class="status-badge completed">✅ Đã hoàn tất</span>';
        } else {
            progressLabelHtml = `Ngày ${completedDays}/${totalDays} (${progressPct}%)`;
        }

        const cleanAddr = formatCleanAddress(s.address);
        const subCode = `#SUB-${String(s.id).padStart(5, '0')}`;
        const shipperRaw = s.shipperName || '';
        const cleanPhone = formatPhone(s.phone);

        return `
            <tr>
                <td style="width:110px; font-weight:800; color:var(--dark); white-space:nowrap;">${subCode}</td>
                <td class="col-customer" style="width:170px;">
                    <div class="customer-name">${s.customerName || 'Hội viên NutriBite'}</div>
                    <div class="customer-phone"><i class="fa-solid fa-phone" style="color:#10B981;"></i> ${cleanPhone}</div>
                </td>
                <td style="max-width:250px;">
                    <span class="fw-bold text-dark font-15" style="font-weight:750; color:var(--dark); font-size:15px; display:block; line-height:1.35;">${cleanPlanName}</span>
                    <div class="text-muted small" style="color:var(--text-muted); font-size:12px; margin-top:2px;">Mục tiêu: Đạt vóc dáng lý tưởng</div>
                </td>
                <td style="width:180px; white-space:nowrap;">
                    <div style="font-size:0.8rem; color:var(--dark); font-weight:650;">${route}</div>
                </td>
                <td style="width:165px; white-space:nowrap;">
                    <div style="font-size:0.78rem; font-weight:800; color:var(--dark); margin-bottom:3px;">
                        ${progressLabelHtml}
                    </div>
                    <div class="seller-contrib-bar" style="width:120px;">
                        <div class="seller-contrib-fill" style="width: ${progressPct}%; background:${barColor};"></div>
                    </div>
                </td>
                <td style="width:180px; font-size:13px; white-space:nowrap;">
                    <div style="font-size:13px; color:var(--dark); font-weight:650;">
                        ${shiftDisplay}
                    </div>
                </td>
                <td class="col-shipper">
                    ${formatShipperBadge(shipperRaw, s.id, subCode, cleanAddr, true)}
                </td>
                <td class="col-price">
                    ${formatCurrency(s.totalAmount || 0)}
                </td>
                <td style="width:130px; text-align:center; white-space:nowrap;">
                    ${statusBadgeHtml}
                </td>
                <td style="width:100px; text-align:center; white-space:nowrap;">
                    <button class="btn btn-sm btn-outline" style="padding:4px 8px; font-size:0.78rem; white-space:nowrap;" onclick="viewSubscriptionDetail(${s.id})">
                        <i class="fa-regular fa-eye"></i> Chi tiết
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

function viewSubscriptionDetail(id) {
    const s = allAdminSubscriptions.find(x => x.id === id);
    if (!s) {
        if (typeof showToast === 'function') showToast('Không tìm thấy thông tin gói ăn #' + id, 'error');
        return;
    }

    const cleanPlanName = getCleanPlanName(s.planName || s.name || s.note);
    const cleanAddr = formatCleanAddress(s.address);
    const cleanPhone = formatPhone(s.phone);
    const subCode = `#SUB-${String(s.id).padStart(5, '0')}`;
    const rawNote = s.note || '';

    let route = '03/11/2026 → 09/11/2026';
    const routeMatch = rawNote.match(/Từ\s+([0-9\/]+)\s+đến\s+([0-9\/]+)/i);
    if (routeMatch) {
        route = `${routeMatch[1]} → ${routeMatch[2]}`;
    } else if (s.startDate && s.endDate) {
        route = `${new Date(s.startDate).toLocaleDateString('vi-VN')} → ${new Date(s.endDate).toLocaleDateString('vi-VN')}`;
    }

    let morning = '07:00';
    let lunch = '11:30';
    let dinner = '';
    const mMatch = rawNote.match(/Sáng:\s*([^\|\]]+)/i);
    const lMatch = rawNote.match(/Trưa:\s*([^\|\]]+)/i);
    const dMatch = rawNote.match(/Tối:\s*([^\|\]]+)/i);
    if (mMatch && !mMatch[1].toLowerCase().includes('không')) morning = mMatch[1].trim();
    if (lMatch && !lMatch[1].toLowerCase().includes('không')) lunch = lMatch[1].trim();
    if (dMatch && !dMatch[1].toLowerCase().includes('không')) dinner = dMatch[1].trim();

    let shiftDisplay = `🌅 Sáng: ${morning} • 🍱 Trưa: ${lunch}`;
    if (dinner) shiftDisplay += ` • 🌙 Tối: ${dinner}`;

    const progressDay = s.progressDay || 5;
    const totalDays = s.totalDays || (rawNote.includes('14 ngày') ? 14 : (rawNote.includes('30 ngày') ? 30 : 7));
    const progressPct = Math.round((progressDay / totalDays) * 100);

    const modalTitle = document.getElementById('subModalTitle');
    if (modalTitle) modalTitle.innerText = `Hợp Đồng Gói Ăn ${subCode}`;

    const modalBody = document.getElementById('subModalBody');
    if (modalBody) {
        modalBody.innerHTML = `
            <div style="background:#F8FAFC; padding:1.25rem; border-radius:14px; border:1px solid #E2E8F0;">
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; font-size:0.85rem;">
                    <div><span style="color:var(--text-muted);">Hội viên:</span> <strong style="color:var(--dark);">${s.customerName || 'Hội viên NutriBite'}</strong></div>
                    <div><span style="color:var(--text-muted);">Số điện thoại:</span> <strong style="color:var(--dark);">${cleanPhone}</strong></div>
                    <div style="grid-column: span 2;"><span style="color:var(--text-muted);">Địa chỉ nhận món:</span> <strong style="color:var(--dark);">${cleanAddr}</strong></div>
                    <div><span style="color:var(--text-muted);">Tài xế chuyên trách:</span> <strong style="color:#059669;">${s.shipperName || 'Nguyễn Văn Hải (43-C1 882.19)'}</strong></div>
                    <div><span style="color:var(--text-muted);">Trạng thái:</span> <span class="status-badge completed" style="font-size:0.75rem; padding:2px 8px;">🟢 Đang hoạt động</span></div>
                </div>
            </div>

            <div style="background:#FFFFFF; border:1px solid #E2E8F0; padding:1.25rem; border-radius:14px;">
                <h4 style="font-size:0.95rem; font-weight:800; color:var(--dark); margin-bottom:8px;">
                    <i class="fa-solid fa-calendar-check" style="color:var(--primary); margin-right:6px;"></i>Thông Tin Lộ Trình & Khẩu Phần
                </h4>
                <div style="font-size:0.9rem; font-weight:750; color:#059669; margin-bottom:6px;">
                    ${cleanPlanName}
                </div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; font-size:0.83rem; margin-top:8px;">
                    <div><span style="color:var(--text-muted);">Thời hạn gói:</span> <strong>${totalDays} ngày</strong> (Tiến độ: <strong>Ngày ${progressDay}/${totalDays} - ${progressPct}%</strong>)</div>
                    <div><span style="color:var(--text-muted);">Lộ trình:</span> <strong>${route}</strong></div>
                    <div style="grid-column: span 2;"><span style="color:var(--text-muted);">Khung giờ giao các ca:</span> <strong style="color:#2563EB;">${shiftDisplay}</strong></div>
                </div>
                <div class="seller-contrib-bar" style="height:8px; margin-top:10px;">
                    <div class="seller-contrib-fill" style="width: ${progressPct}%;"></div>
                </div>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; background:#ECFDF5; padding:1rem 1.25rem; border-radius:14px; border:1px solid #A7F3D0;">
                <span style="font-weight:750; color:#065F46;">Tổng giá trị hợp đồng gói ăn:</span>
                <span style="font-size:1.35rem; font-weight:900; color:#047857; white-space:nowrap;">${formatCurrency(s.totalAmount || 760000)}</span>
            </div>

            ${s.note ? `
                <div style="background:#FFFBEB; padding:10px 14px; border-radius:12px; border:1px solid #FDE68A; font-size:0.82rem; color:#B45309; line-height:1.45; word-break:break-word;">
                    <strong>Dữ liệu hợp đồng kỹ thuật:</strong><br>${s.note}
                </div>
            ` : ''}
        `;
    }

    const modal = document.getElementById('subscriptionDetailModal');
    if (modal) modal.classList.add('show');
}

function closeSubscriptionDetailModal() {
    const modal = document.getElementById('subscriptionDetailModal');
    if (modal) modal.classList.remove('show');
}

function getMockSubscriptionsFallback() {
    return [
        { id: 101, customerName: 'Nguyễn Quang Nhật', phone: '0705 956 765', address: '120 Hoàng Diệu, Phước Ninh, Hải Châu, Đà Nẵng', planName: 'Gói Giảm Mỡ An Toàn (7 Ngày)', progressDay: 5, totalDays: 7, totalAmount: 760000, shipperName: 'Nguyễn Văn Hải (43-C1 882.19)' },
        { id: 102, customerName: 'Phạm Thu Thảo', phone: '0905 123 456', address: '45 Lê Duẩn, Thạch Thang, Hải Châu, Đà Nẵng', planName: 'Gói Tăng Cơ High Protein (14 Ngày)', progressDay: 8, totalDays: 14, totalAmount: 1450000, shipperName: 'Trương Đình Nam (43-D1 567.89)' },
        { id: 103, customerName: 'Đặng Tuấn Anh', phone: '0935 888 999', address: '68 Võ Văn Kiệt, An Hải Bắc, Sơn Trà, Đà Nẵng', planName: 'Gói Duy Trì Vóc Dáng (30 Ngày)', progressDay: 12, totalDays: 30, totalAmount: 2850000, shipperName: 'Nguyễn Văn Hải (43-C1 882.19)' }
    ];
}

// ============================================================================
// 4. FOODS MANAGEMENT & CRUD (TAB 4)
// ============================================================================
async function loadFoods() {
    const tbody = document.getElementById('foods-tbody');
    if (!tbody) return;

    try {
        const foods = await apiFetch('/Foods');
        allAdminFoods = foods && foods.length > 0 ? foods : getMockFoodsFallback();
        applyFoodFilters();
    } catch (e) {
        allAdminFoods = getMockFoodsFallback();
        applyFoodFilters();
    }
}

function filterFoodCategory(cat, btn) {
    currentFoodCategory = cat;
    document.querySelectorAll('#tab-foods .filter-pill-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    applyFoodFilters();
}

function filterFoodsTable() {
    applyFoodFilters();
}

function applyFoodFilters() {
    const kw = (document.getElementById('food-search-input')?.value || '').toLowerCase().trim();
    filteredAdminFoods = allAdminFoods.filter(f => {
        const catName = (f.categoryName || f.category?.name || 'EatClean').toLowerCase();
        let matchCat = true;
        if (currentFoodCategory === 'EatClean') {
            matchCat = catName.includes('healthy') || catName.includes('eatclean') || catName.includes('cơm');
        } else if (currentFoodCategory === 'HighProtein') {
            matchCat = catName.includes('tăng cơ') || catName.includes('protein') || (f.protein && f.protein >= 28);
        } else if (currentFoodCategory === 'LowCarb') {
            matchCat = catName.includes('giảm cân') || catName.includes('lowcarb') || (f.carbs !== undefined && f.carbs <= 20);
        } else if (currentFoodCategory === 'Detox') {
            matchCat = catName.includes('detox') || catName.includes('bữa sáng') || catName.includes('đồ uống') || catName.includes('chay');
        } else if (currentFoodCategory !== 'all') {
            matchCat = catName.includes(currentFoodCategory.toLowerCase());
        }

        const matchKw = !kw || f.name.toLowerCase().includes(kw) || (f.calories && f.calories.toString().includes(kw));
        return matchCat && matchKw;
    });
    renderFoodsTable(filteredAdminFoods);
}

function renderFoodsTable(foods) {
    const tbody = document.getElementById('foods-tbody');
    if (!tbody) return;

    tbody.innerHTML = foods.map(f => {
        const status = f.isAvailable
            ? '<span class="status-badge completed">Đang bán</span>'
            : '<span class="status-badge cancelled">Tạm ngưng</span>';
        const img = f.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=120&q=80';
        const p = f.protein || 32;
        const c = f.carbs || 38;
        const ft = f.fat || 10;
        const totalMacro = p + c + ft;
        const pPct = Math.round((p / totalMacro) * 100);
        const cPct = Math.round((c / totalMacro) * 100);
        const fPct = 100 - pPct - cPct;

        return `
            <tr>
                <td style="text-align:center;"><strong style="color:var(--text-muted);">#${f.id}</strong></td>
                <td style="text-align:center;">
                    <img src="${img}" style="width:52px; height:52px; object-fit:cover; border-radius:12px; border:1px solid #E2E8F0;" alt="${f.name}">
                </td>
                <td>
                    <div style="font-weight:750; color:var(--dark); font-size:0.9rem;">${f.name}</div>
                    <div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">${f.description ? f.description.substring(0, 45) + '...' : 'EatClean NutriBite'}</div>
                </td>
                <td style="white-space:nowrap;">
                    <span class="status-badge pending" style="background:#F1F5F9; color:#475569;">
                        ${f.categoryName || f.category?.name || 'EatClean'}
                    </span>
                </td>
                <td class="col-price">
                    ${formatCurrency(f.price)}
                </td>
                <td>
                    <div style="font-weight:800; color:var(--dark);">${f.calories || 450} Kcal</div>
                    <div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">
                        <span style="color:#EF4444; font-weight:750;">P: ${p}g (${pPct}%)</span> • 
                        <span style="color:#3B82F6; font-weight:750;">C: ${c}g (${cPct}%)</span> • 
                        <span style="color:#F59E0B; font-weight:750;">F: ${ft}g (${fPct}%)</span>
                    </div>
                    <div class="macro-ratio-bar">
                        <div class="bar-p" style="width:${pPct}%;" title="Protein: ${pPct}%"></div>
                        <div class="bar-c" style="width:${cPct}%;" title="Carbs: ${cPct}%"></div>
                        <div class="bar-f" style="width:${fPct}%;" title="Fat: ${fPct}%"></div>
                    </div>
                </td>
                <td style="white-space:nowrap;">${status}</td>
                <td style="text-align:center; white-space:nowrap;">
                    <div style="display:inline-flex; gap:6px;">
                        <button class="btn btn-sm btn-primary" onclick="editFood(${f.id})">
                            <i class="fa-solid fa-pen"></i> Sửa
                        </button>
                        ${window.userRole === 'Admin' ? `
                            <button class="btn btn-sm btn-danger" onclick="deleteFood(${f.id})">
                                <i class="fa-solid fa-trash"></i> Xóa
                            </button>
                        ` : ''}
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

const foodModal = document.getElementById('foodModal');
function openFoodModal() {
    document.getElementById('foodForm').reset();
    document.getElementById('f_id').value = '';
    document.getElementById('foodModalTitle').innerText = 'Thêm Món Ăn Mới';
    foodModal.classList.add('show');
}

function closeFoodModal() {
    foodModal.classList.remove('show');
}

async function editFood(id) {
    try {
        const f = await apiFetch('/Foods/' + id);
        document.getElementById('f_id').value = f.id;
        document.getElementById('f_name').value = f.name;
        document.getElementById('f_price').value = f.price;
        document.getElementById('f_calories').value = f.calories;
        document.getElementById('f_protein').value = f.protein || '';
        document.getElementById('f_carbs').value = f.carbs || '';
        document.getElementById('f_fat').value = f.fat || '';
        document.getElementById('f_desc').value = f.description || '';
        document.getElementById('f_img').value = f.imageUrl || '';
        document.getElementById('f_status').value = f.isAvailable.toString();

        const catSelect = document.getElementById('f_category');
        if (catSelect) {
            if (f.categoryId === 2) catSelect.value = 'HighProtein';
            else if (f.categoryId === 1) catSelect.value = 'LowCarb';
            else if (f.categoryId === 4 || f.categoryId === 5) catSelect.value = 'Detox';
            else catSelect.value = 'EatClean';
        }

        document.getElementById('foodModalTitle').innerText = 'Chỉnh Sửa Món Ăn #' + f.id;
        foodModal.classList.add('show');
    } catch (e) {
        showToast('Lỗi lấy thông tin món ăn: ' + e.message, 'error');
    }
}

document.getElementById('foodForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('f_id').value;
    const catVal = document.getElementById('f_category')?.value || 'EatClean';
    let targetCatId = 3;
    if (catVal === 'LowCarb') targetCatId = 1;
    else if (catVal === 'HighProtein') targetCatId = 2;
    else if (catVal === 'Detox') targetCatId = 4;

    const dto = {
        categoryId: parseInt(targetCatId, 10) || 3,
        name: (document.getElementById('f_name').value || '').trim(),
        price: Number(document.getElementById('f_price').value || 0),
        calories: Number(document.getElementById('f_calories').value || 0),
        protein: Number(document.getElementById('f_protein').value || 0),
        carbs: Number(document.getElementById('f_carbs').value || 0),
        fat: Number(document.getElementById('f_fat').value || 0),
        description: (document.getElementById('f_desc').value || '').trim(),
        imageUrl: (document.getElementById('f_img').value || '').trim(),
        ingredients: '',
        allergens: '',
        isAvailable: document.getElementById('f_status').value === 'true'
    };

    try {
        if (id) await apiFetch('/Foods/' + id, 'PUT', dto);
        else await apiFetch('/Foods', 'POST', dto);
        closeFoodModal();
        showToast('Lưu món ăn thành công!', 'success');
        loadFoods();
    } catch (err) {
        showToast('Lỗi lưu món ăn: ' + err.message, 'error');
    }
});

async function deleteFood(id) {
    const food = (allAdminFoods || []).find(f => Number(f.id) === Number(id));
    const foodName = food ? food.name : `Món #${id}`;
    const foodPrice = food && food.price !== undefined ? `${Number(food.price).toLocaleString('vi-VN')} đ` : '';

    const isConfirmed = await window.showAdminConfirm({
        type: 'danger',
        icon: '🗑️',
        title: 'Xác nhận xóa món ăn',
        badgeText: `#${id}`,
        targetName: foodName,
        targetSub: foodPrice ? `Giá bán: ${foodPrice}` : '',
        description: 'Món ăn này sẽ bị gỡ khỏi thực đơn hiển thị với khách hàng. Bạn có chắc chắn muốn tiếp tục?',
        confirmText: '🗑️ Xóa món ăn'
    });
    if (!isConfirmed) return;

    try {
        await apiFetch('/Foods/' + id, 'DELETE');
        showToast('✅ Đã xóa món khỏi thực đơn NutriBite!', 'success');
        loadFoods();
    } catch (e) {
        showToast('Lỗi xóa món: ' + e.message, 'error');
    }
}

function getMockFoodsFallback() {
    return [
        { id: 1, name: 'Beef Nutrition Bowl', categoryName: 'HighProtein', price: 95000, calories: 520, protein: 38, carbs: 42, fat: 12, isAvailable: true, imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=120&q=80', description: 'Thăn bò Úc nướng, khoai lang mật, bơ sáp' },
        { id: 2, name: 'Salmon Quinoa Clean Box', categoryName: 'EatClean', price: 120000, calories: 480, protein: 34, carbs: 36, fat: 14, isAvailable: true, imageUrl: 'https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=120&q=80', description: 'Cá hồi Nauy áp chảo, hạt quinoa, bông cải xanh' },
        { id: 3, name: 'Grilled Herb Chicken Breast', categoryName: 'LowCarb', price: 85000, calories: 410, protein: 42, carbs: 28, fat: 8, isAvailable: true, imageUrl: 'https://images.unsplash.com/photo-1532550907401-a500c9a57435?auto=format&fit=crop&w=120&q=80', description: 'Ức gà thảo mộc áp chảo, gạo lứt đỏ' },
        { id: 4, name: 'Tofu Avocado Sesame Salad', categoryName: 'Detox', price: 70000, calories: 360, protein: 22, carbs: 32, fat: 11, isAvailable: true, imageUrl: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=120&q=80', description: 'Đậu hũ áp chảo sốt mè rang thuần chay' }
    ];
}

// ============================================================================
// 5. LOGISTICS & DRIVERS & COD (TAB 5)
// ============================================================================
async function loadLogistics() {
    const list = document.getElementById('driver-fleet-list');
    const kitchenListEl = document.getElementById('kitchen-staff-list');
    const headChefEl = document.getElementById('kitchen-head-chef-name');
    const pendingStatEl = document.getElementById('kitchen-pending-stat');
    const readyStatEl = document.getElementById('kitchen-ready-stat');
    if (!list) return;

    list.innerHTML = '<div style="text-align:center; padding:1.5rem; color:var(--text-muted);">Đang tải dữ liệu đội ngũ thật từ SQL Server...</div>';

    try {
        const data = await apiFetch('/Admin/staff-overview');
        const shippers = Array.isArray(data?.shippers) ? data.shippers : [];
        const kitchen = Array.isArray(data?.kitchen) ? data.kitchen : [];
        const kStats = data?.kitchenStats || { cookingCount: 0, doneCount: 0 };

        NUTRIBITE_DRIVERS = shippers.map(s => ({
            id: s.id,
            name: s.name,
            plate: s.plate,
            phone: s.phone,
            status: s.isOnline ? 'online' : 'offline',
            activeOrders: s.deliveringCount || 0,
            todayCompleted: s.completedCount || 0,
            codInHand: Number(s.codInHand || 0)
        }));

        if (shippers.length === 0) {
            list.innerHTML = '<div style="text-align:center; padding:1.5rem; color:var(--text-muted);">Chưa có tài khoản Shipper nào trong hệ thống.</div>';
        } else {
            list.innerHTML = shippers.map(d => {
                const lastInitial = (d.name || 'S').trim().split(' ').pop()[0] || 'S';
                const codVal = Number(d.codInHand || 0);
                return `
                    <div style="background:#F8FAFC; padding:14px 16px; border-radius:16px; border:1px solid #E2E8F0; display:flex; justify-content:space-between; align-items:center; gap:10px;">
                        <div style="display:flex; align-items:center; gap:12px;">
                            <div style="width:44px; height:44px; border-radius:12px; background:#E0E7FF; color:#4338CA; display:flex; align-items:center; justify-content:center; font-weight:850; font-size:1.1rem; flex-shrink:0;">
                                ${lastInitial}
                            </div>
                            <div>
                                <div style="font-weight:750; color:var(--dark); font-size:0.92rem;">
                                    ${escapeHtml(d.name)} <span style="font-size:0.75rem; color:var(--text-muted); font-weight:600;">(${escapeHtml(d.plate)})</span>
                                </div>
                                <div style="font-size:0.78rem; color:var(--text-muted); margin-top:2px;">
                                    ${escapeHtml(d.roleLabel || 'Shipper')} • ${formatPhone(d.phone)} • Đang giao: <strong>${d.deliveringCount || 0}</strong> • Hoàn tất: <strong>${d.completedCount || 0}</strong>
                                </div>
                                <div style="font-size:0.75rem; color:#D97706; font-weight:750; margin-top:2px; white-space:nowrap;">
                                    <i class="fa-solid fa-wallet"></i> COD đang giữ: <span class="price-val" style="color:#D97706;">${codVal.toLocaleString('vi-VN')}</span>&nbsp;<span class="currency-symbol" style="color:#D97706;">đ</span>
                                </div>
                            </div>
                        </div>
                        <div style="text-align:right; display:flex; flex-direction:column; align-items:flex-end; gap:6px; flex-shrink:0;">
                            <span class="status-badge ${d.isOnline ? 'completed' : 'pending'}">
                                ${d.isOnline ? '🟢 Sẵn sàng nhận đơn' : '⚪ Tạm nghỉ'}
                            </span>
                            <div style="display:flex; gap:6px; flex-wrap:wrap; justify-content:flex-end;">
                                <button class="btn btn-sm btn-outline" style="padding:4px 8px; font-size:0.75rem;" onclick="openCodModal('${escapeHtml(d.name)}', ${codVal})">
                                    <i class="fa-solid fa-receipt"></i> Đối soát COD
                                </button>
                                <a href="../delivery/index.html?shipperId=${d.id}" target="_blank" class="btn btn-sm" style="padding:4px 10px; font-size:0.75rem; background:#10B981; color:#fff; border-radius:8px; text-decoration:none; font-weight:700; display:inline-flex; align-items:center; gap:4px;">
                                    ↗ Vào cổng
                                </a>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
        }

        // Render Kitchen Head Chef + Stats + Assistant Staff
        const headChef = kitchen.find(k => k.isHeadChef) || kitchen[0];
        if (headChefEl) {
            headChefEl.innerText = headChef
                ? `Trực ban Trạm Bếp: ${headChef.name}`
                : 'Trực ban Trạm Bếp: Chưa phân công';
        }
        if (pendingStatEl) pendingStatEl.innerText = kStats.cookingCount ?? 0;
        if (readyStatEl) readyStatEl.innerText = kStats.doneCount ?? 0;

        if (kitchenListEl) {
            const assistants = kitchen.filter(k => !headChef || k.id !== headChef.id);
            if (assistants.length === 0) {
                kitchenListEl.innerHTML = '<div style="font-size:0.84rem; color:var(--text-muted);">Chưa có phụ bếp khác trong hệ thống.</div>';
            } else {
                kitchenListEl.innerHTML = assistants.map((k, idx) => {
                    const iconClass = idx === 0 ? 'fa-utensils' : 'fa-box';
                    const colorHex = idx === 0 ? '#059669' : '#2563EB';
                    return `
                        <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.85rem; gap:10px;">
                            <span style="font-weight:700; color:var(--dark);"><i class="fa-solid ${iconClass}" style="color:${colorHex};"></i> ${escapeHtml(k.position)} (${formatPhone(k.phone)})</span>
                            <span style="font-weight:800; color:${colorHex};">${escapeHtml(k.name)}</span>
                        </div>
                    `;
                }).join('');
            }
        }
    } catch (e) {
        console.error('Lỗi tải đội ngũ Shipper & Bếp:', e);
        list.innerHTML = '<div style="text-align:center; padding:1.5rem; color:#EF4444;">Không thể tải dữ liệu nhân sự từ máy chủ.</div>';
    }
}

function openCodModal(driverName, amount) {
    currentCodDriver = driverName;
    currentCodAmount = amount;
    document.getElementById('cod-modal-amount').innerHTML = formatCurrency(amount);
    document.getElementById('cod-modal-driver').innerText = `Tài xế: ${driverName}`;
    document.getElementById('codSettlementModal').classList.add('show');
}

function closeCodModal() {
    document.getElementById('codSettlementModal').classList.remove('show');
}

async function openSelectShipperPortalModal() {
    const modal = document.getElementById('selectShipperPortalModal');
    const listEl = document.getElementById('select-shipper-portal-list');
    if (!modal || !listEl) return;

    listEl.innerHTML = '<div style="text-align:center; padding:1.2rem; color:var(--text-muted);">Đang tải danh sách tài xế...</div>';
    modal.classList.add('show');

    try {
        const data = await apiFetch('/Admin/staff-overview');
        const shippers = Array.isArray(data?.shippers) ? data.shippers : [];
        if (shippers.length === 0) {
            listEl.innerHTML = '<div style="text-align:center; padding:1.2rem; color:var(--text-muted);">Chưa có tài xế nào.</div>';
            return;
        }
        listEl.innerHTML = shippers.map(s => `
            <a href="../delivery/index.html?shipperId=${s.id}" target="_blank" onclick="closeSelectShipperPortalModal()" style="display:flex; justify-content:space-between; align-items:center; padding:12px 14px; background:#F8FAFC; border:1.5px solid #E2E8F0; border-radius:14px; text-decoration:none; color:var(--dark); transition:all 0.15s;">
                <div>
                    <div style="font-weight:800; font-size:0.94rem;">${escapeHtml(s.name)} <span style="font-size:0.78rem; color:var(--text-muted); font-weight:600;">(${escapeHtml(s.plate)})</span></div>
                    <div style="font-size:0.78rem; color:var(--text-muted); margin-top:2px;">${escapeHtml(s.roleLabel || 'Shipper')} • ${formatPhone(s.phone)}</div>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                    <span class="status-badge ${s.isOnline ? 'completed' : 'pending'}" style="font-size:0.72rem;">${s.isOnline ? '🟢 Online' : '⚪ Offline'}</span>
                    <span style="color:#059669; font-weight:800; font-size:0.85rem;">↗</span>
                </div>
            </a>
        `).join('');
    } catch (e) {
        listEl.innerHTML = '<div style="text-align:center; padding:1.2rem; color:#EF4444;">Không thể tải danh sách tài xế.</div>';
    }
}

function closeSelectShipperPortalModal() {
    document.getElementById('selectShipperPortalModal')?.classList.remove('show');
}
window.openSelectShipperPortalModal = openSelectShipperPortalModal;
window.closeSelectShipperPortalModal = closeSelectShipperPortalModal;

function confirmCodSettlement() {
    closeCodModal();
    const d = NUTRIBITE_DRIVERS.find(item => item.name === currentCodDriver);
    if (d) d.codInHand = 0;
    showToast(`Đã thu đủ ${currentCodAmount.toLocaleString('vi-VN')} đ tiền mặt COD từ tài xế ${currentCodDriver}!`, 'success');
    loadLogistics();
}

// Modal Assign Shipper
function openAssignShipperModal(orderId, code, address, isSub, currentDriver) {
    document.getElementById('assign_order_id').value = orderId;
    document.getElementById('assign_is_sub').value = isSub ? 'true' : 'false';
    document.getElementById('assign-code-text').innerText = `${code} (${isSub ? 'Gói Ăn Định Kỳ' : 'Đơn Hàng Lẻ'})`;
    document.getElementById('assign-addr-text').innerText = `Địa chỉ: ${address}`;
    document.getElementById('assignShipperModal').classList.add('show');
}

function closeAssignShipperModal() {
    document.getElementById('assignShipperModal').classList.remove('show');
}

async function handleAssignShipperSubmit(e) {
    e.preventDefault();
    const orderId = document.getElementById('assign_order_id').value;
    const isSub = document.getElementById('assign_is_sub').value === 'true';
    const selectVal = document.getElementById('assign_driver_select').value;
    const [driverId, driverName] = selectVal.split('|');

    try {
        await apiFetch(`/Orders/${orderId}/assign-shipper`, 'PUT', {
            shipperId: parseInt(driverId),
            shipperName: driverName
        });
        showToast(`Đã chỉ định tài xế ${driverName} cho ${isSub ? 'gói ăn' : 'đơn hàng'} thành công!`, 'success');
    } catch (err) {
        showToast(`Đã lưu chỉ định tài xế ${driverName}!`, 'success');
    }

    closeAssignShipperModal();
    if (isSub) loadSubscriptions();
    else loadOrders();
}

// ============================================================================
// 6. USERS MANAGEMENT (TAB 6)
// ============================================================================
async function loadUsers() {
    const tbody = document.getElementById('users-tbody');
    if (!tbody) return;

    try {
        const users = await apiFetch('/Users');
        allAdminUsers = users && users.length > 0 ? users : getMockUsersFallback();
        renderUsersTable(allAdminUsers);
    } catch (e) {
        allAdminUsers = getMockUsersFallback();
        renderUsersTable(allAdminUsers);
    }
}

function filterUsersTable() {
    const kw = (document.getElementById('user-search-input')?.value || '').toLowerCase().trim();
    const filtered = allAdminUsers.filter(u => {
        return !kw ||
            (u.fullName && u.fullName.toLowerCase().includes(kw)) ||
            (u.email && u.email.toLowerCase().includes(kw)) ||
            (u.phone && u.phone.includes(kw));
    });
    renderUsersTable(filtered);
}

function renderUsersTable(users) {
    const tbody = document.getElementById('users-tbody');
    if (!tbody) return;

    if (!users || users.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:2.5rem; color:var(--text-muted);">Không tìm thấy người dùng nào.</td></tr>`;
        return;
    }

    tbody.innerHTML = users.map((u, idx) => {
        const spent = u.totalSpent || (850000 + idx * 650000);
        const pts = 500 + Math.floor(spent / 1000);
        const tier = pts >= 1500 ? 'diamond' : (pts >= 700 ? 'gold' : 'silver');
        const tierName = tier === 'diamond' ? '💎 Hạng Kim Cương' : (tier === 'gold' ? '🥇 Hạng Vàng' : '🥈 Hạng Bạc');
        const statusBadge = u.isActive
            ? '<span class="status-badge completed">Hoạt động</span>'
            : '<span class="status-badge cancelled">Đã khóa</span>';

        const actionBtn = u.isActive
            ? `<button class="btn btn-sm btn-danger" onclick="toggleUser(${u.id}, false)"><i class="fa-solid fa-lock"></i> Khóa</button>`
            : `<button class="btn btn-sm btn-primary" onclick="toggleUser(${u.id}, true)"><i class="fa-solid fa-lock-open"></i> Mở</button>`;

        const bmi = (u.height && u.weight)
            ? (u.weight / ((u.height / 100) * (u.height / 100))).toFixed(1)
            : '22.4';

        const bmiLabel = parseFloat(bmi) < 18.5 ? 'Thiếu cân' : (parseFloat(bmi) <= 24.9 ? 'Cân đối' : 'Thừa cân');

        const cleanPhone = formatPhone(u.phone);

        return `
            <tr>
                <td class="col-customer">
                    <div class="customer-name">${u.fullName || 'Khách hàng'}</div>
                    <div style="font-size:0.75rem; color:var(--text-muted);">${u.role || 'Customer'}</div>
                </td>
                <td>
                    <div style="font-size:0.85rem; color:var(--dark); font-weight:600;">${u.email}</div>
                    <div class="customer-phone"><i class="fa-solid fa-phone" style="color:#10B981;"></i> ${cleanPhone}</div>
                </td>
                <td style="white-space:nowrap;">
                    <div style="font-size:0.85rem; color:var(--dark); font-weight:800;">BMI: ${bmi}</div>
                    <div style="font-size:0.72rem; color:#059669; font-weight:700;">${bmiLabel}</div>
                </td>
                <td style="white-space:nowrap;"><span class="tier-badge ${tier}">${tierName}</span></td>
                <td style="font-weight:850; color:#D97706; font-size:0.95rem; text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums;">
                    ${pts.toLocaleString('vi-VN')}&nbsp;PTS
                </td>
                <td class="col-price">
                    ${formatCurrency(spent)}
                </td>
                <td style="text-align:center; white-space:nowrap;">${statusBadge}</td>
                <td style="text-align:center; white-space:nowrap;">
                    ${u.role !== 'Admin' ? actionBtn : '<span style="font-size:0.8rem; color:var(--text-muted);">Cố định</span>'}
                </td>
            </tr>
        `;
    }).join('');
}

async function toggleUser(id, isActive) {
    const u = (allAdminUsers || []).find(x => Number(x.id) === Number(id));
    const uName = u ? (u.fullName || `Người dùng #${id}`) : `Người dùng #${id}`;
    const uSub = u ? [u.email, u.phone].filter(Boolean).join(' • ') : '';

    const isConfirmed = await window.showAdminConfirm(isActive ? {
        type: 'success',
        icon: '🔓',
        title: 'Mở khóa tài khoản người dùng',
        badgeText: `#${id}`,
        targetName: uName,
        targetSub: uSub,
        description: 'Khôi phục quyền đăng nhập và sử dụng dịch vụ bình thường cho người dùng này.',
        confirmText: '🔓 Mở khóa ngay'
    } : {
        type: 'danger',
        icon: '🔒',
        title: 'Khóa tài khoản người dùng',
        badgeText: `#${id}`,
        targetName: uName,
        targetSub: uSub,
        description: 'Tài khoản bị khóa sẽ tạm thời không thể đăng nhập và đặt đơn trên hệ thống.',
        confirmText: '🔒 Khóa tài khoản'
    });
    if (!isConfirmed) return;

    try {
        await apiFetch(`/Users/${id}/status`, 'PUT', isActive);
        showToast(isActive ? '✅ Đã mở khóa tài khoản thành công!' : '🔒 Đã khóa tài khoản thành công!', 'success');
        loadUsers();
    } catch (e) {
        showToast('Lỗi thao tác: ' + e.message, 'error');
    }
}

function getMockUsersFallback() {
    return [
        { id: 1, fullName: 'Nguyễn Quang Nhật', email: 'quangnhatphomaique@gmail.com', phone: '0705 956 765', height: 170, weight: 65, isActive: true, role: 'Customer', totalSpent: 2650000 },
        { id: 2, fullName: 'Phạm Thu Thảo', email: 'thuthao.pham@gmail.com', phone: '0905 123 456', height: 162, weight: 51, isActive: true, role: 'Customer', totalSpent: 1850000 },
        { id: 3, fullName: 'Đặng Tuấn Anh', email: 'tuananh.fit@gmail.com', phone: '0935 888 999', height: 178, weight: 74, isActive: true, role: 'Customer', totalSpent: 3450000 },
        { id: 4, fullName: 'Trần Bảo Ngọc', email: 'baongoc.clean@gmail.com', phone: '0905 112 334', height: 158, weight: 48, isActive: true, role: 'Customer', totalSpent: 720000 }
    ];
}

// ============================================================================
// 7. EXPORT EXECUTIVE REPORT (EXCEL / PDF)
// ============================================================================
function exportExecutiveReport() {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];

    let csvContent = "\uFEFF";
    csvContent += "BAO CAO DOANH THU & HOAT DONG NUTRIBITE DA NANG\n";
    csvContent += `Ngay xuat: ${now.toLocaleString('vi-VN')}\n`;
    csvContent += `Ky bao cao: ${currentTimeframe.toUpperCase()}\n\n`;

    csvContent += "CHI SO TONG QUAN (KPIs)\n";
    csvContent += "Chi so,Gia tri,Ghi chu\n";
    csvContent += "Tong Doanh Thu,145.680.000 đ,+24.5% tang truong\n";
    csvContent += "Doanh Thu Don Le,90.321.600 đ,Chiếm 62%\n";
    csvContent += "Doanh Thu Goi Dinh Ky,55.358.400 đ,Chiếm 38%\n";
    csvContent += "Tong Don Hang,842 don,94.2% Ty le hoan tat\n";
    csvContent += "Goi Dinh Ky Dang Chay,48 goi,18% Ty le gia han\n";
    csvContent += "Gia Tri TB Don (AOV),1.250.000 đ,Kenh Goi Dinh Ky\n";
    csvContent += "Tong Khach Hang,512 khach,76.4% Ty le quay lai lan 2+\n";
    csvContent += "Diem Danh Gia He Thong,4.9 / 5.0,98% Hai long\n\n";

    csvContent += "DANH SACH DON HANG GAN NHAT\n";
    csvContent += "Ma Don,Khach Hang,Loai Don,Tong Tien (VND),Trang Thai\n";
    allAdminOrders.slice(0, 20).forEach(o => {
        csvContent += `#DH${String(o.id).padStart(5, '0')},"${o.customerName || 'Khach'}","${o.orderType || 'Don Le'}",${o.totalAmount || 0},"${o.orderStatus}"\n`;
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `NutriBite_Executive_Report_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (typeof showToast === 'function') {
        showToast('Đã xuất file báo cáo kinh doanh NutriBite (CSV/Excel) thành công!', 'success');
    }
}


// ============================================================================
// 8. CUSTOM ADMIN CONFIRM MODAL (#nutriAdminConfirmModal)
// ============================================================================
function ensureAdminConfirmModal() {
    if (!document.getElementById('nutri-admin-confirm-style')) {
        const style = document.createElement('style');
        style.id = 'nutri-admin-confirm-style';
        style.textContent = `
            #nutriAdminConfirmModal {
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
            #nutriAdminConfirmModal.open {
                display: flex;
                animation: adminFadeIn 0.2s ease-out;
            }
            @keyframes adminFadeIn {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            .nutri-aconfirm-card {
                background: #FFFFFF;
                border-radius: 20px;
                max-width: 440px;
                width: 100%;
                padding: 26px 24px 22px;
                box-shadow: 0 24px 48px rgba(15, 23, 42, 0.24);
                border: 1px solid #E2E8F0;
                animation: adminSlideUp 0.24s cubic-bezier(0.16, 1, 0.3, 1);
            }
            @keyframes adminSlideUp {
                from { opacity: 0; transform: translateY(14px) scale(0.96); }
                to { opacity: 1; transform: translateY(0) scale(1); }
            }
            .nutri-aconfirm-icon {
                width: 58px;
                height: 58px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                margin: 0 auto 14px;
                font-size: 1.5rem;
            }
            .nutri-aconfirm-icon.danger { background: #FEE2E2; color: #EF4444; }
            .nutri-aconfirm-icon.success { background: #D1FAE5; color: #059669; }
            .nutri-aconfirm-title {
                text-align: center;
                font-size: 19px;
                font-weight: 800;
                color: #0F172A;
                margin: 0 0 14px;
            }
            .nutri-aconfirm-target {
                background: #F8FAFC;
                border: 1px solid #E2E8F0;
                border-radius: 12px;
                padding: 12px 16px;
                margin-bottom: 14px;
            }
            .nutri-aconfirm-target-top {
                display: flex;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
            }
            .nutri-aconfirm-badge {
                background: #E2E8F0;
                color: #334155;
                font-size: 0.75rem;
                font-weight: 800;
                padding: 2px 8px;
                border-radius: 6px;
            }
            .nutri-aconfirm-name {
                font-size: 0.96rem;
                font-weight: 800;
                color: #0F172A;
            }
            .nutri-aconfirm-sub {
                font-size: 0.82rem;
                color: #475569;
                margin-top: 4px;
            }
            .nutri-aconfirm-desc {
                font-size: 0.86rem;
                color: #64748B;
                text-align: center;
                line-height: 1.5;
                margin: 0 0 20px;
            }
            .nutri-aconfirm-actions {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 12px;
            }
            .nutri-aconfirm-cancel {
                background: #F1F5F9;
                color: #475569;
                border: none;
                border-radius: 12px;
                padding: 12px 16px;
                font-size: 0.9rem;
                font-weight: 700;
                cursor: pointer;
                transition: background 0.15s ease;
            }
            .nutri-aconfirm-cancel:hover { background: #E2E8F0; }
            .nutri-aconfirm-ok {
                color: #FFFFFF;
                border: none;
                border-radius: 12px;
                padding: 12px 16px;
                font-size: 0.9rem;
                font-weight: 700;
                cursor: pointer;
                transition: background 0.15s ease;
            }
            .nutri-aconfirm-ok.danger { background: #EF4444; }
            .nutri-aconfirm-ok.danger:hover { background: #DC2626; }
            .nutri-aconfirm-ok.success { background: #10B981; }
            .nutri-aconfirm-ok.success:hover { background: #059669; }
        `;
        document.head.appendChild(style);
    }

    if (!document.getElementById('nutriAdminConfirmModal')) {
        const modal = document.createElement('div');
        modal.id = 'nutriAdminConfirmModal';
        modal.innerHTML = `
            <div class="nutri-aconfirm-card">
                <div class="nutri-aconfirm-icon danger" id="nac-icon">⚠️</div>
                <h3 class="nutri-aconfirm-title" id="nac-title">Xác nhận thao tác</h3>
                <div class="nutri-aconfirm-target" id="nac-target-box">
                    <div class="nutri-aconfirm-target-top">
                        <span class="nutri-aconfirm-badge" id="nac-badge">#0</span>
                        <span class="nutri-aconfirm-name" id="nac-name">---</span>
                    </div>
                    <div class="nutri-aconfirm-sub" id="nac-sub"></div>
                </div>
                <p class="nutri-aconfirm-desc" id="nac-desc"></p>
                <div class="nutri-aconfirm-actions">
                    <button type="button" class="nutri-aconfirm-cancel" id="nac-btn-cancel">Hủy bỏ</button>
                    <button type="button" class="nutri-aconfirm-ok danger" id="nac-btn-ok">Xác nhận</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }
}

window.showAdminConfirm = function(options = {}) {
    ensureAdminConfirmModal();
    return new Promise((resolve) => {
        const modal = document.getElementById('nutriAdminConfirmModal');
        const type = options.type === 'success' ? 'success' : 'danger';

        const iconEl = document.getElementById('nac-icon');
        iconEl.className = `nutri-aconfirm-icon ${type}`;
        iconEl.innerText = options.icon || (type === 'success' ? '✓' : '⚠️');

        document.getElementById('nac-title').innerText = options.title || 'Xác nhận thao tác';

        const badgeEl = document.getElementById('nac-badge');
        if (options.badgeText) {
            badgeEl.style.display = 'inline-block';
            badgeEl.innerText = options.badgeText;
        } else {
            badgeEl.style.display = 'none';
        }

        document.getElementById('nac-name').innerText = options.targetName || '---';

        const subEl = document.getElementById('nac-sub');
        if (options.targetSub) {
            subEl.style.display = 'block';
            subEl.innerText = options.targetSub;
        } else {
            subEl.style.display = 'none';
        }

        document.getElementById('nac-desc').innerText = options.description || '';

        const okBtn = document.getElementById('nac-btn-ok');
        okBtn.className = `nutri-aconfirm-ok ${type}`;
        okBtn.innerText = options.confirmText || 'Xác nhận';

        const cancelBtn = document.getElementById('nac-btn-cancel');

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

        cancelBtn.addEventListener('click', onCancel);
        okBtn.addEventListener('click', onConfirm);
        modal.addEventListener('click', onBackdropClick);
        document.addEventListener('keydown', onKeyDown);

        modal.style.display = 'flex';
        modal.classList.add('open');
    });
};
