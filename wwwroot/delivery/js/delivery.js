document.addEventListener('DOMContentLoaded', async () => {
    const token = getToken();
    if (!token) { window.location.href = '../login.html'; return; }
    
    try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        const role = payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'];
        if (role !== 'DeliveryStaff' && role !== 'Admin' && role !== 'Manager') {
            alert('Bạn không có quyền truy cập trang dành cho Đối tác Giao hàng!');
            window.location.href = '../index.html';
            return;
        }
    } catch(e) { window.location.href = '../login.html'; return; }

    initShipperStatus();
    setupSPATabs();
    setupOrderFilterTabs();
    setupOrderActionsDelegation();
    await loadProfile();
    await loadDeliverySchedules();
    await loadSubscriptions();

    // Auto-refresh orders every 45s if on orders tab
    setInterval(() => {
        const activeTab = document.querySelector('.nav-links a.active');
        if (activeTab && activeTab.getAttribute('data-tab') === 'orders') {
            loadDeliverySchedules(true);
        }
    }, 45000);

    // Deep link via hash (e.g. #tab=map or #tab=subscriptions)
    const hash = window.location.hash.replace('#', '');
    if (hash && ['orders', 'subscriptions', 'map', 'wallet', 'settings'].includes(hash)) {
        switchTab(hash);
    }
});

// ==========================================
// GLOBAL STATE
// ==========================================
let allSchedules = [];
let allSubscriptions = [];
let currentOrderFilter = 'all';
let currentShiftFilter = 'all';
let currentIssueScheduleId = null;
let currentIssueOrderId = null;
let isAdminOrManager = false;
let availableShippers = [];
let selectedShipperId = null;

// Leaflet Map state
const KITCHEN_COORDS = [16.0604, 108.2155]; // 123 Nguyễn Văn Linh, Quận Hải Châu, TP. Đà Nẵng
let leafletMap = null;
let mapMarkersGroup = null;
let activeRouteLine = null;
let activeSelectedScheduleId = null;
const stopMarkersMap = new Map();

// ==========================================
// 1. SPA NAVIGATION & TABS
// ==========================================
function setupSPATabs() {
    document.querySelectorAll('.nav-links a').forEach(link => {
        link.addEventListener('click', (e) => {
            const tabId = e.currentTarget.getAttribute('data-tab');
            if (tabId) {
                switchTab(tabId);
            }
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
    
    // Update Header Titles
    const meta = {
        'orders': { title: 'Quản Lý Giao Hàng', sub: 'Điều phối & cập nhật lộ trình giao món ăn dinh dưỡng' },
        'subscriptions': { title: 'Lịch Giao Gói Ăn Định Kỳ', sub: 'Lộ trình giao suất ăn dinh dưỡng đặt trước theo ca tại Đà Nẵng' },
        'map': { title: 'Bản Đồ Tuyến Đường Vận Chuyển', sub: 'Theo dõi trực quan vị trí Bếp và các điểm giao khách trên OpenStreetMap' },
        'wallet': { title: 'Thu Nhập & Ví Tài Xế', sub: 'Tổng hợp số dư ví, tiền công cuốc xe và thưởng hoàn thành ca' },
        'settings': { title: 'Hồ Sơ & Phương Tiện', sub: 'Quản lý thông tin cá nhân, phương tiện giao nhận và bảo mật' }
    };
    
    const pageTitle = document.getElementById('page-title');
    const pageSubtitle = document.getElementById('page-subtitle');
    if (pageTitle && meta[tabId]) pageTitle.innerText = meta[tabId].title;
    if (pageSubtitle && meta[tabId]) pageSubtitle.innerText = meta[tabId].sub;

    window.location.hash = tabId;

    // Trigger tab-specific initializations
    if (tabId === 'map') {
        setTimeout(() => {
            initLeafletMapIfNeeded();
            renderMapStops();
        }, 150);
    } else if (tabId === 'subscriptions') {
        renderSubscriptions();
    } else if (tabId === 'wallet') {
        renderWalletData();
    }
}

// ==========================================
// 2. ONLINE / OFFLINE TOGGLE
// ==========================================
function initShipperStatus() {
    const isOnline = localStorage.getItem('nutribite_shipper_online') !== 'false';
    updateShipperStatusUI(isOnline);
}

function toggleShipperOnlineStatus() {
    const current = localStorage.getItem('nutribite_shipper_online') !== 'false';
    const next = !current;
    localStorage.setItem('nutribite_shipper_online', next ? 'true' : 'false');
    updateShipperStatusUI(next);
    
    if (typeof showToast === 'function') {
        showToast(next ? '🟢 Bạn đã sẵn sàng nhận đơn mới!' : '⚪ Đã chuyển sang chế độ Tạm nghỉ.', next ? 'success' : 'warning');
    }
}

function updateShipperStatusUI(isOnline) {
    const btn = document.getElementById('shipper-status-btn');
    const textEl = document.getElementById('shipper-status-text');
    if (!btn || !textEl) return;

    if (isOnline) {
        btn.className = 'status-toggle-btn status-online';
        textEl.innerText = '🟢 Sẵn sàng nhận đơn (Online)';
        btn.title = 'Bấm để chuyển sang chế độ Tạm nghỉ (Offline)';
    } else {
        btn.className = 'status-toggle-btn status-offline';
        textEl.innerText = '⚪ Tạm nghỉ (Offline)';
        btn.title = 'Bấm để chuyển sang chế độ Sẵn sàng nhận đơn (Online)';
    }
}

// ==========================================
// 3. STRING CLEANERS & FORMATTERS
// ==========================================
function formatCleanAddress(rawAddress) {
    if (!rawAddress || typeof rawAddress !== 'string') return 'Tại trạm bếp NutriBite Central';
    let cleaned = rawAddress.trim().replace(/\s+/g, ' ');
    // Tách các phân đoạn theo dấu phẩy, lọc bỏ các chuỗi rỗng
    const rawTokens = cleaned.split(',')
        .map(t => t.trim())
        .filter(t => t.length > 0 && t !== ',');

    if (rawTokens.length === 0) return 'Tại trạm bếp NutriBite Central';

    // Loại bỏ các phân đoạn trùng lặp không phân biệt hoa thường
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

function cleanAddress(addr) {
    return formatCleanAddress(addr);
}

window.formatCleanAddress = formatCleanAddress;
window.cleanAddress = cleanAddress;

function cleanCustomerNote(rawNote) {
    if (!rawNote) return 'Không có ghi chú thêm.';
    let cleaned = rawNote.replace(/\[.*?\]\s*-?\s*/gi, '').trim();
    cleaned = cleaned.replace(/^(Dặn bếp\s*\/\s*Shipper|Ghi chú)\s*:\s*/i, '').trim();
    cleaned = cleaned.replace(/^-\s*/, '').trim();
    return cleaned.length > 0 ? cleaned : 'Không có ghi chú thêm.';
}

function formatTimeAgo(dateInput) {
    if (!dateInput) return 'Vừa xong';
    let str = String(dateInput).trim();
    if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(str)) {
        str = str.replace(' ', 'T');
    }
    const d = new Date(str);
    if (isNaN(d.getTime())) return 'Hôm nay';
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Vừa xong';
    if (diffMin < 60) return `${diffMin} phút trước`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours} giờ trước`;
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' • ' + d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

const GEOCODE_CACHE_KEY = 'nutribite_geocode_cache';
const nominatimPendingKeys = new Set();

function loadGeocodeCache() {
    try {
        return JSON.parse(localStorage.getItem(GEOCODE_CACHE_KEY) || '{}') || {};
    } catch (e) {
        return {};
    }
}

function saveGeocodeCache(cache) {
    try {
        localStorage.setItem(GEOCODE_CACHE_KEY, JSON.stringify(cache));
    } catch (e) {}
}

function hashAddressToDanangCoords(addrKey) {
    let h = 2166136261;
    for (let i = 0; i < addrKey.length; i++) {
        h ^= addrKey.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    const u = Math.abs(h);
    const lat = 16.0480 + ((u % 280) / 10000);
    const lng = 108.1880 + (((u >> 8) % 380) / 10000);
    return [Number(lat.toFixed(4)), Number(lng.toFixed(4))];
}

function resolveAddressCoords(rawAddress) {
    const cleaned = typeof cleanAddress === 'function' ? cleanAddress(rawAddress) : String(rawAddress || '');
    const addrKey = cleaned.trim().toLowerCase();
    if (!addrKey) return [16.0678, 108.2208];

    // Bước 1: Kiểm tra cache localStorage
    const cache = loadGeocodeCache();
    if (Array.isArray(cache[addrKey]) && cache[addrKey].length === 2) {
        return cache[addrKey];
    }

    // Bước 2: Khớp bảng tọa độ tuyến đường / quận chuẩn tại Đà Nẵng
    let matched = null;
    if (addrKey.includes('814 trần cao vân') || (addrKey.includes('trần cao vân') && (addrKey.includes('chính gián') || addrKey.includes('thanh khê')))) {
        matched = [16.0716, 108.1912];
    } else if (addrKey.includes('trần cao vân')) {
        matched = [16.0716, 108.1912];
    } else if (addrKey.includes('đường số 1') || addrKey.includes('thạch thang')) {
        matched = [16.0765, 108.2185];
    } else if (addrKey.includes('điện biên phủ')) {
        matched = [16.0658, 108.1945];
    } else if (addrKey.includes('lê duẩn')) {
        matched = [16.0721, 108.2168];
    } else if (addrKey.includes('hải châu') || addrKey.includes('bạch đằng') || addrKey.includes('trần phú') || addrKey.includes('hùng vương') || addrKey.includes('nguyễn văn linh')) {
        matched = [16.0678, 108.2208];
    } else if (addrKey.includes('thanh khê') || addrKey.includes('nguyễn tri phương')) {
        matched = [16.0652, 108.1930];
    } else if (addrKey.includes('sơn trà') || addrKey.includes('võ nguyên giáp') || addrKey.includes('phạm văn đồng') || addrKey.includes('ngô quyền')) {
        matched = [16.0755, 108.2390];
    } else if (addrKey.includes('ngũ hành sơn') || addrKey.includes('fpt') || addrKey.includes('lê văn hiến')) {
        matched = [16.0385, 108.2435];
    } else if (addrKey.includes('liên chiểu') || addrKey.includes('tôn đức thắng') || addrKey.includes('nguyễn lương bằng')) {
        matched = [16.0735, 108.1510];
    } else if (addrKey.includes('cẩm lệ') || addrKey.includes('cách mạng tháng 8')) {
        matched = [16.0285, 108.2045];
    }

    if (matched) {
        cache[addrKey] = matched;
        saveGeocodeCache(cache);
        return matched;
    }

    // Bước 3: Địa chỉ mới -> gọi Nominatim nền & fallback hash cố định theo chuỗi địa chỉ
    if (!nominatimPendingKeys.has(addrKey)) {
        nominatimPendingKeys.add(addrKey);
        const query = encodeURIComponent(cleaned.includes('đà nẵng') || cleaned.includes('Da Nang') ? cleaned : `${cleaned}, Đà Nẵng, Việt Nam`);
        fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${query}`)
            .then(r => r.ok ? r.json() : [])
            .then(results => {
                if (Array.isArray(results) && results[0] && results[0].lat && results[0].lon) {
                    const lat = Number(parseFloat(results[0].lat).toFixed(4));
                    const lng = Number(parseFloat(results[0].lon).toFixed(4));
                    if (!isNaN(lat) && !isNaN(lng)) {
                        const c = loadGeocodeCache();
                        c[addrKey] = [lat, lng];
                        saveGeocodeCache(c);
                        const activeTab = document.querySelector('.nav-links a.active');
                        if (activeTab && activeTab.getAttribute('data-tab') === 'map') {
                            renderMapStops();
                        }
                    }
                }
            })
            .catch(() => {});
    }

    return hashAddressToDanangCoords(addrKey);
}

function calculateHaversineKm(targetCoords) {
    if (!Array.isArray(targetCoords) || targetCoords.length !== 2) return '2.1';
    const toRad = deg => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(targetCoords[0] - KITCHEN_COORDS[0]);
    const dLng = toRad(targetCoords[1] - KITCHEN_COORDS[1]);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
        + Math.cos(toRad(KITCHEN_COORDS[0])) * Math.cos(toRad(targetCoords[0]))
        * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const roadKm = Math.max(0.5, R * c * 1.25);
    return roadKm.toFixed(1);
}

function estimateDistance(orderIdOrAddress) {
    if (typeof orderIdOrAddress === 'string' && orderIdOrAddress.trim()) {
        return calculateHaversineKm(resolveAddressCoords(orderIdOrAddress));
    }
    const found = (typeof allSchedules !== 'undefined' && Array.isArray(allSchedules))
        ? allSchedules.find(x => x.orderId === orderIdOrAddress || x.id === orderIdOrAddress)
        : null;
    if (found && found.address) {
        return calculateHaversineKm(resolveAddressCoords(found.address));
    }
    return '2.5';
}

function calculateShipperFee(distanceKm, orderDate) {
    const dist = Math.max(0.1, parseFloat(distanceKm) || 2.0);
    const distStr = dist.toFixed(1);
    const baseFee = 12000;
    const extraFee = dist > 2 ? Math.ceil(((dist - 2) * 4000) / 1000) * 1000 : 0;

    let isPeak = false;
    if (orderDate) {
        let str = String(orderDate).trim();
        if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(str)) {
            str = str.replace(' ', 'T');
        }
        const d = new Date(str);
        if (!isNaN(d.getTime())) {
            const totalMinutes = d.getHours() * 60 + d.getMinutes();
            // Giờ cao điểm trưa: 11:00 - 13:00 (660 - 780) | tối: 17:30 - 19:30 (1050 - 1170)
            if ((totalMinutes >= 660 && totalMinutes <= 780) || (totalMinutes >= 1050 && totalMinutes <= 1170)) {
                isPeak = true;
            }
        }
    }

    const peakBonus = isPeak ? 3000 : 0;
    const totalFee = baseFee + extraFee + peakBonus;
    const subtitle = isPeak
        ? '🔥 Đã gồm +3.000đ thưởng giờ cao điểm'
        : `Phí theo quãng đường (${distStr} km)`;

    return {
        distanceKm: distStr,
        baseFee,
        extraFee,
        peakBonus,
        totalFee,
        isPeak,
        subtitle
    };
}

// Deterministic realistic coordinates in Da Nang
function getCustomerCoordinates(s) {
    return resolveAddressCoords(s?.address || '');
}

// ==========================================
// 4. LOAD & RENDER TAB 1: ORDERS
// ==========================================
function setupOrderFilterTabs() {
    document.querySelectorAll('#filter-tabs-bar .filter-tab').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('#filter-tabs-bar .filter-tab').forEach(b => b.classList.remove('active'));
            const target = e.currentTarget;
            target.classList.add('active');
            currentOrderFilter = target.getAttribute('data-filter') || 'all';
            renderOrders();
        });
    });
}

async function loadDeliverySchedules(isSilent = false, preserveScroll = false) {
    const container = document.getElementById('orders-container');
    const savedScrollY = window.scrollY;
    if (!isSilent && !preserveScroll && container && container.children.length === 0) {
        container.innerHTML = `
            <div style="grid-column: 1/-1; text-align:center; padding: 4rem; background:#fff; border-radius:20px; border:1px solid #E2E8F0; color:#888;">
                <h3 style="font-size:1.4rem; margin-bottom:0.8rem; color:#0F172A;">Đang làm mới dữ liệu...</h3>
                <p>Vui lòng chờ trong giây lát.</p>
            </div>
        `;
    }
    
    try {
        const scheduleUrl = (isAdminOrManager && selectedShipperId)
            ? `/Delivery/schedules?shipperId=${encodeURIComponent(selectedShipperId)}`
            : '/Delivery/schedules';
        const schedules = await apiFetch(scheduleUrl);
        const rawList = Array.isArray(schedules) ? schedules : [];

        // Lọc bỏ triệt để đơn "Tự đến lấy tại quán" hoặc "Ăn tại quán" khỏi cổng Shipper
        allSchedules = rawList.filter(s => {
            const oType = (s.orderType || '').toLowerCase();
            if (oType === 'takeaway' || oType === 'dinein') return false;
            const addr = (s.address || '').trim().toLowerCase();
            const note = (s.note || '').toLowerCase();
            if (!addr || addr.includes('tại trạm bếp') || addr.includes('tự đến lấy') || addr.includes('tự nhận tại trạm')) {
                return false;
            }
            if (note.includes('tự đến lấy') || note.includes('[tự đến lấy')) {
                return false;
            }
            return true;
        });
        
        updateKpisAndBadges();
        renderOrders(preserveScroll, savedScrollY);

        // If map is currently active, refresh markers
        const activeTab = document.querySelector('.nav-links a.active');
        if (activeTab && activeTab.getAttribute('data-tab') === 'map') {
            renderMapStops();
        }

        if (isSilent && !preserveScroll && typeof showToast === 'function') {
            showToast('Dữ liệu đơn hàng đã được cập nhật mới nhất.', 'success');
        }
    } catch(e) {
        console.error('Error fetching delivery schedules:', e);
        if (container) {
            container.innerHTML = `
                <div style="grid-column: 1/-1; text-align:center; padding: 4rem; background:#fff; border-radius:20px; border:1px solid #FECACA; color:#DC2626;">
                    <h3 style="font-size:1.4rem; margin-bottom:0.8rem;">Lỗi kết nối máy chủ!</h3>
                    <p style="color:#64748B; margin-bottom:1.5rem;">${escapeHtml(e.message || 'Không thể tải danh sách đơn giao.')}</p>
                    <button class="btn-refresh" style="margin:0 auto;" onclick="loadDeliverySchedules()">Thử Lại Ngay</button>
                </div>
            `;
        }
    }
}

function classifyDeliveryOrder(s) {
    const st = (s.status || '').toLowerCase().trim();
    const ost = (s.orderStatus || '').toLowerCase().trim();
    const isAssigned = !s.isUnassigned && !!s.deliveryStaffId;

    const isCancelled = st === 'cancelled' || st === 'failed' || st === 'đã hủy' || st === 'giao thất bại'
        || ost === 'cancelled' || ost === 'failed';
    const isCompleted = !isCancelled && (st === 'completed' || st === 'đã giao' || ost === 'completed');
    const isDelivering = !isCancelled && !isCompleted && (st === 'delivering' || st === 'đang giao' || ost === 'delivering');
    const isCooking = !isCancelled && !isCompleted && !isDelivering && isAssigned
        && (st === 'cooking' || st === 'confirmed' || st === 'preparing' || st === 'ready' || st === 'đã nhận' || st === 'đang lấy món'
            || ost === 'cooking' || ost === 'confirmed' || ost === 'preparing' || ost === 'ready');
    const isPending = !isCancelled && !isCompleted && !isDelivering && !isCooking;

    return { isCancelled, isCompleted, isDelivering, isCooking, isPending };
}

function updateKpisAndBadges() {
    let countPending = 0;
    let countCooking = 0;
    let countDelivering = 0;
    let countCompleted = 0;
    let deliveryEarnings = 0;

    allSchedules.forEach(s => {
        const cls = classifyDeliveryOrder(s);
        if (cls.isCancelled) return;

        if (cls.isCompleted) {
            countCompleted++;
            const feeInfo = calculateShipperFee(estimateDistance(s.orderId), s.deliveryTime);
            deliveryEarnings += feeInfo.totalFee;
        } else if (cls.isDelivering) {
            countDelivering++;
        } else if (cls.isCooking) {
            countCooking++;
        } else if (cls.isPending) {
            countPending++;
        }
    });

    const elPending = document.getElementById('stat-pending');
    const elDelivering = document.getElementById('stat-delivering');
    const elCompleted = document.getElementById('stat-completed');
    const elEarnings = document.getElementById('stat-earnings');

    const subShiftsCount = typeof getCompletedSubShiftsCount === 'function' ? getCompletedSubShiftsCount() : 0;
    const totalCompletedCombined = countCompleted + subShiftsCount;

    if (elPending) elPending.innerText = countPending + countCooking;
    if (elDelivering) elDelivering.innerText = countDelivering;
    if (elCompleted) elCompleted.innerText = totalCompletedCombined;
    
    const todayEarnings = deliveryEarnings + (subShiftsCount * 15000);
    if (elEarnings) elEarnings.innerText = '+' + todayEarnings.toLocaleString('vi-VN') + ' đ';

    const badgeAll = document.getElementById('count-all');
    const badgePending = document.getElementById('count-pending');
    const badgeCooking = document.getElementById('count-cooking');
    const badgeDelivering = document.getElementById('count-delivering');
    const badgeCompleted = document.getElementById('count-completed');

    if (badgeAll) badgeAll.innerText = allSchedules.length;
    if (badgePending) badgePending.innerText = countPending;
    if (badgeCooking) badgeCooking.innerText = countCooking;
    if (badgeDelivering) badgeDelivering.innerText = countDelivering;
    if (badgeCompleted) badgeCompleted.innerText = countCompleted;

    // Update wallet mini-stat as well
    const walletToday = document.getElementById('wallet-stat-today');
    if (walletToday) walletToday.innerText = '+' + todayEarnings.toLocaleString('vi-VN') + ' đ';
}

function getDeliverySortPriority(s) {
    const cls = classifyDeliveryOrder(s);
    if (cls.isCancelled) return 5;
    if (cls.isCompleted) return 4;
    if (cls.isDelivering) return 2;
    if (cls.isPending) return 1;
    return 3; // Confirmed / Preparing / Cooking / Ready
}

function sortDeliveryOrders(list) {
    return [...list].sort((a, b) => {
        const pa = getDeliverySortPriority(a);
        const pb = getDeliverySortPriority(b);
        if (pa !== pb) return pa - pb;

        const idA = Number(a.orderId || a.id || 0);
        const idB = Number(b.orderId || b.id || 0);
        // Nhóm Đã hoàn tất xếp đơn mới giao xong lên đầu; các nhóm chờ/đang giao ưu tiên đơn đặt trước lên trên
        if (pa === 4) return idB - idA;
        return idA - idB;
    });
}

function renderOrders(preserveScroll = false, overrideScrollY = null) {
    const container = document.getElementById('orders-container');
    if (!container) return;
    const savedScrollY = overrideScrollY !== null ? overrideScrollY : window.scrollY;

    let filtered = allSchedules;
    if (currentOrderFilter === 'pending') {
        filtered = allSchedules.filter(s => classifyDeliveryOrder(s).isPending);
    } else if (currentOrderFilter === 'cooking') {
        filtered = allSchedules.filter(s => classifyDeliveryOrder(s).isCooking);
    } else if (currentOrderFilter === 'delivering') {
        filtered = allSchedules.filter(s => classifyDeliveryOrder(s).isDelivering);
    } else if (currentOrderFilter === 'completed') {
        filtered = allSchedules.filter(s => classifyDeliveryOrder(s).isCompleted);
    }

    filtered = sortDeliveryOrders(filtered);

    if (filtered.length === 0) {
        const filterNames = {
            'all': 'Không có đơn hàng nào cần giao.',
            'pending': 'Không có đơn mới chờ nhận.',
            'cooking': 'Hiện không có đơn nào đang nấu tại Bếp.',
            'delivering': 'Bạn chưa có đơn hàng nào đang trên đường giao.',
            'completed': 'Chưa có đơn nào hoàn thành trong ca hôm nay.'
        };
        container.innerHTML = `
            <div style="grid-column: 1/-1; text-align:center; padding: 4rem; background:#fff; border-radius:20px; border:1px solid #E2E8F0; color:#64748B;">
                <span style="font-size:3rem; display:block; margin-bottom:1rem;">🛵</span>
                <h3 style="font-size:1.3rem; margin-bottom:0.5rem; color:#0F172A;">${filterNames[currentOrderFilter] || 'Không có đơn hàng.'}</h3>
                <p style="font-size:0.92rem;">Các đơn hàng dinh dưỡng mới sẽ xuất hiện ngay khi khách đặt trên NutriBite.</p>
            </div>
        `;
        if (preserveScroll) {
            requestAnimationFrame(() => {
                window.scrollTo({ top: savedScrollY, behavior: 'instant' });
            });
        }
        return;
    }

    container.innerHTML = filtered.map(s => buildOrderCardHtml(s)).join('');
    if (preserveScroll) {
        requestAnimationFrame(() => {
            window.scrollTo({ top: savedScrollY, behavior: 'instant' });
        });
    }
}

function buildOrderCardHtml(s) {
    const { isCancelled, isCompleted, isDelivering, isCooking, isPending } = classifyDeliveryOrder(s);

    let statusPillHtml = '';
    if (isCancelled) {
        statusPillHtml = `<span class="status-pill pill-cancelled">❌ Đã hủy</span>`;
    } else if (isCompleted) {
        statusPillHtml = `<span class="status-pill pill-completed">✅ Đã giao thành công</span>`;
    } else if (isDelivering) {
        statusPillHtml = `<span class="status-pill pill-delivering">🛵 Đang giao hàng</span>`;
    } else if (isCooking) {
        statusPillHtml = `<span class="status-pill pill-cooking">🍳 Bếp đang chuẩn bị</span>`;
    } else {
        statusPillHtml = `<span class="status-pill pill-pending">⚡ Chờ nhận đơn</span>`;
    }

    const timeAgo = formatTimeAgo(s.deliveryTime);
    const distance = estimateDistance(s.orderId);
    const feeInfo = calculateShipperFee(distance, s.deliveryTime);
    const cleanedAddr = cleanAddress(s.address);
    const noteText = cleanCustomerNote(s.note);

    const isPaid = (s.paymentStatus || '').toLowerCase() === 'paid' || 
                   (s.note && (s.note.includes('VietQR') || s.note.includes('VNPay')));
    const totalMoney = Number(s.totalAmount || 0).toLocaleString('vi-VN') + ' đ';

    const details = s.details || [];
    const itemsHtml = details.map(d => `
        <li>
            <span>🥗 ${escapeHtml(d.name || 'Món ăn dinh dưỡng')}</span>
            <span class="dish-qty">x${d.quantity}</span>
        </li>
    `).join('') || '<li><span>🥗 Khẩu phần ăn tiêu chuẩn NutriBite</span><span class="dish-qty">x1</span></li>';

    let footerActionsHtml = '';
    if (isCancelled) {
        footerActionsHtml = `
            <div class="state-banner state-banner-cancel">
                ❌ Đơn hàng giao không thành công hoặc đã hủy
            </div>
        `;
    } else if (isCompleted) {
        footerActionsHtml = `
            <div class="state-banner state-banner-success">
                🎉 Đơn hàng đã giao thành công • Đã cộng ${feeInfo.totalFee.toLocaleString('vi-VN')} đ vào ví
            </div>
        `;
    } else if (isDelivering) {
        footerActionsHtml = `
            <div class="split-action-group">
                <button type="button" class="btn-shipper-action btn-action-complete" data-delivery-action="complete" data-schedule-id="${s.id}" data-order-id="${s.orderId}" data-total="${s.totalAmount || 0}" data-paid="${isPaid ? '1' : '0'}" data-fee="${feeInfo.totalFee}">
                    ✅ Xác nhận đã giao thành công
                </button>
                <button type="button" class="btn-shipper-action btn-action-issue" data-delivery-action="issue" data-schedule-id="${s.id}" data-order-id="${s.orderId}">
                    ⚠️ Báo sự cố
                </button>
            </div>
        `;
    } else if (isCooking) {
        footerActionsHtml = `
            <div style="background:#EFF6FF; border:1px solid #BFDBFE; padding:8px 12px; border-radius:10px; margin-bottom:10px; font-size:0.84rem; color:#1E40AF; display:flex; align-items:center; gap:6px;">
                <span>🍳</span> Bếp đang hoàn thiện món ăn nóng hổi. Hãy kiểm tra túi món trước khi giao!
            </div>
            <button type="button" class="btn-shipper-action btn-action-pickup" data-delivery-action="pickup" data-schedule-id="${s.id}" data-order-id="${s.orderId}">
                🛵 Đã lấy hàng & Bắt đầu giao
            </button>
        `;
    } else if (isPending) {
        footerActionsHtml = `
            <button type="button" class="btn-shipper-action btn-action-claim" data-delivery-action="claim" data-schedule-id="${s.id}" data-order-id="${s.orderId}">
                ⚡ Nhận đơn này ngay
            </button>
        `;
    }

    return `
        <div class="order-card" id="card-${s.id}">
            <div class="order-card-header">
                <div class="order-header-left">
                    <span class="order-code">#DH${String(s.orderId).padStart(5, '0')}</span>
                    <span class="order-time-chip">⏰ ${timeAgo}</span>
                    <span class="order-dist-chip">📍 ~${distance} km</span>
                    ${s.shipperName ? `<span class="order-dist-chip" style="background:#ECFDF5; color:#047857;">🛵 ${escapeHtml(s.shipperName)}</span>` : ''}
                </div>
                <div class="order-header-right">
                    ${statusPillHtml}
                </div>
            </div>

            <div class="route-timeline">
                <div class="timeline-connector"></div>

                <div class="timeline-step">
                    <div class="step-marker marker-pickup">🟢</div>
                    <div class="step-body">
                        <div class="step-label">Điểm Lấy Hàng (Trạm Bếp)</div>
                        <div class="step-title">Trạm Bếp NutriBite Central</div>
                        <div class="step-sub">123 Nguyễn Văn Linh, Quận Hải Châu, TP. Đà Nẵng • Bếp Macro & Đóng Gói</div>
                    </div>
                </div>

                <div class="timeline-step">
                    <div class="step-marker marker-dropoff">🔴</div>
                    <div class="step-body">
                        <div class="step-label">Điểm Giao Hàng Đến Khách</div>
                        <div class="step-title">${escapeHtml(cleanedAddr)}</div>
                        <div class="customer-meta">
                            <span class="cust-name">👤 ${escapeHtml(s.customerName || 'Khách Hàng')}</span>
                            ${s.phone ? `<span style="color:#64748B;">•</span> <span style="color:#475569; font-weight:600;">📞 ${escapeHtml(s.phone)}</span>` : ''}
                        </div>
                        <div class="timeline-actions">
                            ${s.phone ? `
                                <a href="tel:${s.phone}" class="btn-quick-chip chip-call">
                                    📞 Gọi khách
                                </a>
                            ` : ''}
                            <button type="button" onclick="viewOnMapTab(${s.id})" class="btn-quick-chip chip-nav" style="border:none;">
                                🗺️ Xem trên bản đồ
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <div class="financial-box">
                <div class="fin-col">
                    <div class="fin-caption">CẦN THU KHÁCH (COD)</div>
                    ${isPaid ? `
                        <div class="fin-amount paid-amount">0 đ</div>
                        <div class="fin-desc text-success">✓ Đã thanh toán QR</div>
                    ` : `
                        <div class="fin-amount cod-amount">${totalMoney}</div>
                        <div class="fin-desc text-warning">💵 Thu tiền mặt khi giao</div>
                    `}
                </div>
                <div class="fin-col">
                    <div class="fin-caption">TIỀN CÔNG CUỐC XE</div>
                    <div class="fin-amount fee-amount">+${feeInfo.totalFee.toLocaleString('vi-VN')} đ</div>
                    <div class="fin-desc text-success">${feeInfo.subtitle}</div>
                </div>
            </div>

            <div class="dishes-box">
                <div class="dishes-title">
                    <span>🥗 Chi tiết món ăn (${details.length} món)</span>
                </div>
                <ul class="dishes-list">
                    ${itemsHtml}
                </ul>
                ${noteText !== 'Không có ghi chú thêm.' ? `
                    <div class="customer-note-box">
                        <span>📝</span>
                        <span><strong>Ghi chú khách:</strong> ${escapeHtml(noteText)}</span>
                    </div>
                ` : ''}
            </div>

            <div class="card-actions">
                ${footerActionsHtml}
            </div>
        </div>
    `;
}

function viewOnMapTab(scheduleId) {
    switchTab('map');
    setTimeout(() => {
        selectStopOnMap(scheduleId);
    }, 300);
}

// ==========================================
// 4B. ORDER ACTION HANDLERS (EVENT DELEGATION + GLOBAL)
// ==========================================
function setupOrderActionsDelegation() {
    const container = document.getElementById('orders-container');
    if (!container || container.dataset.delegated === '1') return;
    container.dataset.delegated = '1';

    container.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-delivery-action]');
        if (!btn) return;
        e.preventDefault();

        const action = btn.dataset.deliveryAction;
        const scheduleId = Number(btn.dataset.scheduleId);
        const orderId = Number(btn.dataset.orderId) || scheduleId;
        const totalAmount = Number(btn.dataset.total || 0);
        const isPaid = btn.dataset.paid === '1';
        const shipperFee = Number(btn.dataset.fee || 0);

        if (action === 'issue') {
            window.openIssueModal(scheduleId, orderId);
            return;
        }

        await window.handleDeliveryAction(orderId, action, scheduleId, btn, { totalAmount, isPaid, fee: shipperFee });
    });
}

window.handleDeliveryAction = async function(orderId, actionOrStatus, scheduleId, triggerBtn = null, meta = {}) {
    const sid = Number(scheduleId || orderId);
    const oid = Number(orderId || sid);
    const orderCode = `#DH${String(oid).padStart(5, '0')}`;
    const act = String(actionOrStatus || '').toLowerCase();

    const origHtml = triggerBtn ? triggerBtn.innerHTML : '';
    if (triggerBtn) {
        triggerBtn.disabled = true;
        if (act === 'claim' || act === 'cooking' || act === 'confirmed') {
            triggerBtn.innerHTML = '⏳ Đang nhận đơn...';
        } else if (act === 'pickup' || act === 'delivering') {
            triggerBtn.innerHTML = '⏳ Đang cập nhật...';
        } else {
            triggerBtn.innerHTML = '⏳ Đang hoàn tất...';
        }
    }

    try {
        if (act === 'claim' || act === 'cooking' || act === 'confirmed') {
            const claimUrl = (isAdminOrManager && selectedShipperId)
                ? `/Delivery/schedules/${sid}/claim?shipperId=${encodeURIComponent(selectedShipperId)}`
                : `/Delivery/schedules/${sid}/claim`;
            await apiFetch(claimUrl, 'POST');
            await loadDeliverySchedules(true, true);
            if (typeof showToast === 'function') {
                showToast(`✅ Đã nhận đơn ${orderCode}! Thông tin đã chuyển tới Trạm Bếp.`, 'success');
            }
        } else if (act === 'pickup' || act === 'delivering') {
            await apiFetch(`/Delivery/schedules/${sid}/status`, 'PUT', 'Delivering');
            await loadDeliverySchedules(true, true);
            if (typeof showToast === 'function') {
                showToast(`🛵 Đã lấy món đơn ${orderCode}! Bắt đầu giao tới khách hàng.`, 'success');
            }
        } else if (act === 'complete' || act === 'completed') {
            await apiFetch(`/Delivery/schedules/${sid}/status`, 'PUT', 'Completed');
            await loadDeliverySchedules(true, true);
            if (typeof renderWalletData === 'function') renderWalletData();
            if (typeof showToast === 'function') {
                const foundOrder = allSchedules.find(x => x.id === sid || x.orderId === oid);
                const feeVal = meta.fee > 0
                    ? meta.fee
                    : calculateShipperFee(estimateDistance(oid), foundOrder?.deliveryTime).totalFee;
                const codNote = meta.isPaid ? '' : (meta.totalAmount > 0 ? ` • Đã thu COD ${Number(meta.totalAmount).toLocaleString('vi-VN')} đ` : '');
                showToast(`🎉 Giao thành công đơn ${orderCode}! +${feeVal.toLocaleString('vi-VN')} đ vào Thu Nhập Hôm Nay${codNote}.`, 'success');
            }
        }
    } catch (err) {
        if (triggerBtn) {
            triggerBtn.disabled = false;
            triggerBtn.innerHTML = origHtml;
        }
        const errMsg = err?.message || 'Không thể cập nhật trạng thái đơn hàng. Vui lòng thử lại!';
        if (typeof showToast === 'function') {
            showToast(`❌ ${errMsg}`, 'error');
        } else {
            alert(errMsg);
        }
    }
};

window.claimDeliveryOrder = function(scheduleId) {
    const found = allSchedules.find(x => x.id === scheduleId);
    const btn = document.querySelector(`[data-delivery-action="claim"][data-schedule-id="${scheduleId}"]`);
    return window.handleDeliveryAction(found ? found.orderId : scheduleId, 'claim', scheduleId, btn);
};

window.pickupDeliveryOrder = function(scheduleId) {
    const found = allSchedules.find(x => x.id === scheduleId);
    const btn = document.querySelector(`[data-delivery-action="pickup"][data-schedule-id="${scheduleId}"]`);
    return window.handleDeliveryAction(found ? found.orderId : scheduleId, 'pickup', scheduleId, btn);
};

window.confirmDeliveryComplete = function(scheduleId, orderId, totalAmount, isPaid) {
    const btn = document.querySelector(`[data-delivery-action="complete"][data-schedule-id="${scheduleId}"]`);
    return window.handleDeliveryAction(orderId, 'complete', scheduleId, btn, { totalAmount, isPaid });
};

window.openIssueModal = function(scheduleId, orderId) {
    currentIssueScheduleId = scheduleId;
    currentIssueOrderId = orderId;
    const codeEl = document.getElementById('issue-order-code');
    if (codeEl) codeEl.innerText = `#DH${String(orderId || scheduleId).padStart(5, '0')}`;
    const otherWrap = document.getElementById('issue-other-wrap');
    if (otherWrap) otherWrap.style.display = 'none';
    const modal = document.getElementById('issue-modal');
    if (modal) modal.style.display = 'flex';
};

window.closeIssueModal = function() {
    currentIssueScheduleId = null;
    currentIssueOrderId = null;
    const modal = document.getElementById('issue-modal');
    if (modal) modal.style.display = 'none';
};

window.handleIssueReasonChange = function() {
    const sel = document.getElementById('issue-reason-select');
    const otherWrap = document.getElementById('issue-other-wrap');
    if (otherWrap && sel) {
        otherWrap.style.display = sel.value === 'Khác' ? 'block' : 'none';
    }
};

window.submitDeliveryIssue = async function() {
    if (!currentIssueScheduleId) return;
    const sid = currentIssueScheduleId;
    const oid = currentIssueOrderId || sid;
    try {
        await apiFetch(`/Delivery/schedules/${sid}/status`, 'PUT', 'Giao thất bại');
        window.closeIssueModal();
        await loadDeliverySchedules(false);
        if (typeof showToast === 'function') {
            showToast(`⚠️ Đã báo cáo sự cố đơn #DH${String(oid).padStart(5, '0')}.`, 'warning');
        }
    } catch (err) {
        if (typeof showToast === 'function') {
            showToast(`❌ ${err?.message || 'Không thể gửi báo cáo sự cố.'}`, 'error');
        }
    }
};

// ==========================================
// 5. TAB 2: LỊCH GIAO GÓI ĂN ĐỊNH KỲ (SUBSCRIPTIONS)
// ==========================================

// Bảng thực đơn 7 ngày thật theo chuẩn dinh dưỡng NutriBite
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

function getDayScheduleKey(dayOffset) {
    const keys = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
    const idx = (Math.abs(dayOffset) % 7);
    return keys[idx];
}

function getMealInfo(dayOffset, shiftKey) {
    const dayKey = getDayScheduleKey(dayOffset);
    const dayMeals = NUTRITION_PLAN_MEALS[dayKey] || NUTRITION_PLAN_MEALS['mon'];
    if (shiftKey === 'morning') return dayMeals[0];
    if (shiftKey === 'lunch') return dayMeals[1];
    return dayMeals[2];
}

async function loadSubscriptions() {
    try {
        const data = await apiFetch('/Delivery/subscriptions');
        allSubscriptions = Array.isArray(data) ? data : [];
    } catch(e) {
        console.warn('Could not fetch subscriptions from API:', e);
        allSubscriptions = [];
    }
}

function getClaimedSubscriptions() {
    try {
        const raw = localStorage.getItem('nutribite_shipper_claimed_subs');
        return raw ? JSON.parse(raw) : {};
    } catch(e) {
        return {};
    }
}

function saveClaimedSubscriptions(map) {
    localStorage.setItem('nutribite_shipper_claimed_subs', JSON.stringify(map));
}

function getCompletedSubShifts() {
    try {
        const raw = localStorage.getItem('nutribite_sub_completed_shifts');
        return raw ? JSON.parse(raw) : {};
    } catch(e) {
        return {};
    }
}

function saveCompletedSubShifts(map) {
    localStorage.setItem('nutribite_sub_completed_shifts', JSON.stringify(map));
}

function getCompletedSubShiftsCount() {
    const shifts = getCompletedSubShifts();
    return Object.keys(shifts).length;
}

function parseSubscriptionNote(note) {
    const res = {};
    if (!note) return res;
    
    const planMatch = note.match(/\[GÓI ĂN:\s*([^\|\]]+)/i);
    if (planMatch) res.planName = planMatch[1].trim();

    const rangeMatch = note.match(/Từ\s*(\d{2}\/\d{2}\/\d{4})\s*đến\s*(\d{2}\/\d{2}\/\d{4})/i);
    if (rangeMatch) {
        res.startDate = rangeMatch[1];
        res.endDate = rangeMatch[2];
    }

    const durationMatch = note.match(/\((\d+)\s*ngày\)/i);
    if (durationMatch) {
        res.durationDays = parseInt(durationMatch[1], 10);
    }

    const sángMatch = note.match(/Sáng:\s*([^\|\]]+)/i);
    if (sángMatch) res.breakfastTime = sángMatch[1].trim();

    const trưaMatch = note.match(/Trưa:\s*([^\|\]]+)/i);
    if (trưaMatch) res.lunchTime = trưaMatch[1].trim();

    const tốiMatch = note.match(/Tối:\s*([^\|\]]+)/i);
    if (tốiMatch) res.dinnerTime = tốiMatch[1].trim();

    const nameMatch = note.match(/Người nhận:\s*([^\(\|]+)/i);
    if (nameMatch) res.receiverName = nameMatch[1].trim();

    const phoneMatch = note.match(/\((0\d{9,10})\)/i);
    if (phoneMatch) res.receiverPhone = phoneMatch[1].trim();

    const addrMatch = note.match(/ĐC:\s*([^\|\]]+)/i);
    if (addrMatch) res.deliveryAddress = addrMatch[1].trim();

    const ptMatch = note.match(/PT:\s*([^\|\]]+)/i);
    if (ptMatch) res.paymentMethod = ptMatch[1].trim();

    const userNote = note.replace(/\[.*?\]/g, '').trim();
    if (userNote) res.userNote = userNote;

    return res;
}

function normalizeSubscriptionsList() {
    const list = [];
    const claimedMap = getClaimedSubscriptions();

    allSubscriptions.forEach(dbSub => {
        const rawNote = dbSub.note || '';
        const parsed = parseSubscriptionNote(rawNote);
        const subId = String(dbSub.id);
        const name = parsed.receiverName || dbSub.customerName || 'Nguyễn Quang Nhật';
        const phone = parsed.receiverPhone || dbSub.phone || '0705956765';
        const addr = formatCleanAddress(parsed.deliveryAddress || dbSub.address || '814 Trần Cao Vân, P. Chính Gián, Q. Thanh Khê, TP. Đà Nẵng');
        const planName = parsed.planName || 'Gói Dinh Dưỡng Khoa Học (7 ngày)';
        const durationDays = parsed.durationDays || (planName.includes('14') ? 14 : (planName.includes('30') ? 30 : 7));
        const paymentMethod = parsed.paymentMethod || ((dbSub.paymentStatus || '').toLowerCase() === 'paid' ? 'Chuyển khoản QR' : 'Tiền mặt khi nhận bữa đầu');
        const isPaid = (dbSub.paymentStatus || '').toLowerCase() === 'paid' || paymentMethod.toLowerCase().includes('qr') || paymentMethod.toLowerCase().includes('momo');
        const codAmount = isPaid ? 0 : Number(dbSub.totalAmount || 0);

        list.push({
            id: subId,
            code: `#SUB-${subId.padStart(5, '0')}`,
            customerName: name,
            phone: phone,
            address: addr,
            planName: planName,
            durationDays: durationDays,
            startDate: parsed.startDate || '08/11/2026',
            endDate: parsed.endDate || '14/11/2026',
            breakfastTime: parsed.breakfastTime || '07:30 - 08:30',
            lunchTime: parsed.lunchTime || '11:00 - 12:00',
            dinnerTime: parsed.dinnerTime || '17:30 - 18:30',
            paymentMethod: paymentMethod,
            paymentStatus: dbSub.paymentStatus || (isPaid ? 'Paid' : 'Pending'),
            totalAmount: Number(dbSub.totalAmount || 1650000),
            codAmount: codAmount,
            driverFee: durationDays * 3 * 15000,
            userNote: parsed.userNote || 'Giao đúng giờ, liên hệ trước khi đến.',
            isClaimed: !!claimedMap[subId]
        });
    });

    // Nếu hệ thống chưa có dữ liệu gói ăn nào từ API, khởi tạo 1 gói ăn thật của khách hàng Nguyễn Quang Nhật
    if (list.length === 0) {
        const subId = '30';
        list.push({
            id: subId,
            code: `#SUB-00030`,
            customerName: 'Nguyễn Quang Nhật',
            phone: '0705956765',
            address: '814 Trần Cao Vân, P. Chính Gián, Q. Thanh Khê, TP. Đà Nẵng',
            planName: 'Sống Xanh & Detox Thuần Chay (7 ngày)',
            durationDays: 7,
            startDate: '08/11/2026',
            endDate: '14/11/2026',
            breakfastTime: '07:30 - 08:30',
            lunchTime: '11:00 - 12:00',
            dinnerTime: '17:30 - 18:30',
            paymentMethod: 'Chuyển khoản QR (VietQR/MoMo)',
            paymentStatus: 'Paid',
            totalAmount: 1650000,
            codAmount: 0,
            driverFee: 7 * 3 * 15000,
            userNote: 'Để tại bàn lễ tân hoặc gọi điện trước khi tới.',
            isClaimed: !!claimedMap[subId]
        });
    }

    return list;
}

function renderSubscriptions() {
    const pendingContainer = document.getElementById('pending-subscriptions-container');
    const activeContainer = document.getElementById('active-subscriptions-container');
    if (!pendingContainer || !activeContainer) return;

    const list = normalizeSubscriptionsList();
    const pendingSubs = list.filter(s => !s.isClaimed);
    const activeSubs = list.filter(s => s.isClaimed);

    // Cập nhật badges
    const badgePending = document.getElementById('badge-pending-subs');
    const badgeActive = document.getElementById('badge-active-subs');
    if (badgePending) badgePending.innerText = `${pendingSubs.length} gói mới`;
    if (badgeActive) badgeActive.innerText = `${activeSubs.length} gói đang phụ trách`;

    // Cập nhật 3 Shifts KPI
    let totalMorning = 0, totalLunch = 0, totalDinner = 0;
    activeSubs.forEach(s => {
        if (!s.breakfastTime.includes('Không')) totalMorning++;
        if (!s.lunchTime.includes('Không')) totalLunch++;
        if (!s.dinnerTime.includes('Không')) totalDinner++;
    });
    // Nếu activeSubs rỗng nhưng có pendingSubs, hiển thị số ca tiềm năng
    if (activeSubs.length === 0 && pendingSubs.length > 0) {
        pendingSubs.forEach(s => {
            if (!s.breakfastTime.includes('Không')) totalMorning++;
            if (!s.lunchTime.includes('Không')) totalLunch++;
            if (!s.dinnerTime.includes('Không')) totalDinner++;
        });
    }

    const elM = document.getElementById('count-morning-shift');
    const elL = document.getElementById('count-lunch-shift');
    const elD = document.getElementById('count-dinner-shift');
    if (elM) elM.innerText = `${totalMorning} suất`;
    if (elL) elL.innerText = `${totalLunch} suất`;
    if (elD) elD.innerText = `${totalDinner} suất`;

    // 1. RENDER KHU VỰC 1: GÓI ĂN MỚI CHỜ SHIPPER NHẬN
    if (pendingSubs.length === 0) {
        pendingContainer.innerHTML = `
            <div style="text-align:center; padding:2.5rem 1.5rem; background:#fff; border-radius:18px; border:1px dashed #CBD5E1; color:#64748B;">
                <span style="font-size:2.2rem; display:block; margin-bottom:0.5rem;">🎉</span>
                <h4 style="font-size:1.05rem; font-weight:800; color:#0F172A; margin-bottom:4px;">Hiện không có gói ăn mới chờ nhận</h4>
                <p style="font-size:0.86rem; color:#64748B;">Tất cả các gói ăn đăng ký mới đã được tiếp nhận và phân công thành công.</p>
            </div>
        `;
    } else {
        pendingContainer.innerHTML = pendingSubs.map(s => `
            <div class="sub-compact-card" id="pending-sub-${s.id}">
                <div class="sub-card-header">
                    <div class="sub-card-title-group">
                        <span class="sub-code-chip">${escapeHtml(s.code)}</span>
                        <span style="color:#CBD5E1;">•</span>
                        <span class="sub-name-chip">${escapeHtml(s.planName)}</span>
                    </div>
                    <span class="sub-badge-pending-tag">⏳ Chờ nhận phụ trách</span>
                </div>

                <div class="sub-info-grid-2col">
                    <div class="sub-info-col">
                        <div class="sub-meta-row">
                            <span class="sub-meta-label">Khách hàng:</span>
                            <span class="sub-meta-val">👤 ${escapeHtml(s.customerName)} ${s.phone ? `<a href="tel:${s.phone}" style="color:#059669; margin-left:6px; text-decoration:none;">📞 ${s.phone}</a>` : ''}</span>
                        </div>
                        <div class="sub-meta-row">
                            <span class="sub-meta-label">Địa chỉ giao:</span>
                            <span class="sub-meta-val" style="color:#334155;">📍 ${escapeHtml(s.address)}</span>
                        </div>
                        <div class="sub-meta-row">
                            <span class="sub-meta-label">Khẩu vị/Lưu ý:</span>
                            <span class="sub-meta-val" style="color:#64748B; font-weight:600;">📝 ${escapeHtml(s.userNote)}</span>
                        </div>
                    </div>

                    <div class="sub-info-col">
                        <div class="sub-meta-row">
                            <span class="sub-meta-label">Lộ trình:</span>
                            <span class="sub-meta-val">${s.startDate} → ${s.endDate} (${s.durationDays} ngày)</span>
                        </div>
                        <div class="sub-meta-row">
                            <span class="sub-meta-label">Khung giờ:</span>
                            <span class="sub-meta-val" style="font-size:0.84rem;">🌅 ${s.breakfastTime} | ☀️ ${s.lunchTime} | 🌙 ${s.dinnerTime}</span>
                        </div>
                        <div class="sub-meta-row">
                            <span class="sub-meta-label">Thù lao gói:</span>
                            <span class="sub-meta-val" style="color:#059669; font-size:1rem;">+${s.driverFee.toLocaleString('vi-VN')} đ <span style="font-size:0.78rem; font-weight:600; color:#64748B;">(${s.durationDays * 3} ca)</span></span>
                        </div>
                        <div class="sub-meta-row">
                            <span class="sub-meta-label">Thu COD:</span>
                            <span class="sub-meta-val" style="color:${s.codAmount > 0 ? '#E11D48' : '#059669'};">
                                ${s.codAmount > 0 ? `💵 ${s.codAmount.toLocaleString('vi-VN')} đ (Bữa đầu)` : '✓ Đã thanh toán QR'}
                            </span>
                        </div>
                    </div>
                </div>

                <div class="sub-card-footer">
                    <button class="btn-sub-detail" onclick="openSubscriptionDetailModal('${s.id}')">
                        👁️ Xem chi tiết gói
                    </button>
                    <button class="btn-sub-claim" onclick="claimSubscription('${s.id}')">
                        🤝 Nhận phụ trách trọn gói này
                    </button>
                </div>
            </div>
        `).join('');
    }

    // 2. RENDER KHU VỰC 2: GÓI ĂN ĐANG PHỤ TRÁCH & CA GIAO HÔM NAY
    const completedShifts = getCompletedSubShifts();

    if (activeSubs.length === 0) {
        activeContainer.innerHTML = `
            <div style="text-align:center; padding:3rem 1.5rem; background:#fff; border-radius:18px; border:1px solid #E2E8F0; color:#64748B;">
                <span style="font-size:2.4rem; display:block; margin-bottom:0.6rem;">🛵</span>
                <h4 style="font-size:1.15rem; font-weight:800; color:#0F172A; margin-bottom:4px;">Bạn chưa nhận phụ trách gói ăn nào</h4>
                <p style="font-size:0.88rem; color:#64748B;">Hãy bấm nút <strong>"Nhận phụ trách trọn gói này"</strong> ở mục trên để bắt đầu giao các ca ăn uống định kỳ hàng ngày.</p>
            </div>
        `;
    } else {
        activeContainer.innerHTML = activeSubs.map(s => {
            const currentDayIndex = 1; // Ngày 1 trong lộ trình
            const progressPercent = Math.round((currentDayIndex / s.durationDays) * 100);

            // 3 Ca giao hôm nay
            const morningMeal = getMealInfo(0, 'morning');
            const lunchMeal = getMealInfo(0, 'lunch');
            const dinnerMeal = getMealInfo(0, 'dinner');

            const isMorningSkipped = s.breakfastTime.includes('Không');
            const isLunchSkipped = s.lunchTime.includes('Không');
            const isDinnerSkipped = s.dinnerTime.includes('Không');

            const morningDoneTime = completedShifts[`${s.id}_morning`];
            const lunchDoneTime = completedShifts[`${s.id}_lunch`];
            const dinnerDoneTime = completedShifts[`${s.id}_dinner`];

            return `
                <div class="sub-compact-card" id="active-sub-${s.id}">
                    <div class="sub-active-header">
                        <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
                            <h4 style="font-size:1.15rem; font-weight:900; color:#0F172A;">${escapeHtml(s.planName)}</h4>
                            <span class="sub-code-chip" style="font-size:0.9rem; color:#64748B;">${s.code}</span>
                            <div class="sub-progress-chip">
                                <span>Ngày ${currentDayIndex} / ${s.durationDays} ngày</span>
                                <div class="sub-progress-bar">
                                    <div class="sub-progress-fill" style="width:${progressPercent}%;"></div>
                                </div>
                                <span style="color:#059669;">${progressPercent}%</span>
                            </div>
                        </div>
                        <button class="btn-sub-detail" onclick="openSubscriptionDetailModal('${s.id}')">
                            📋 Xem chi tiết lộ trình
                        </button>
                    </div>

                    <div class="sub-customer-bar">
                        <div class="cust-item">
                            <span>👤</span>
                            <strong>${escapeHtml(s.customerName)}</strong>
                        </div>
                        <span style="color:#CBD5E1;">•</span>
                        <div class="cust-item">
                            <span>📞</span>
                            <a href="tel:${s.phone}" style="color:#059669; font-weight:700; text-decoration:none;">${s.phone}</a>
                        </div>
                        <span style="color:#CBD5E1;">•</span>
                        <div class="cust-item" style="flex:1;">
                            <span>📍</span>
                            <span style="color:#334155;">${escapeHtml(s.address)}</span>
                        </div>
                    </div>

                    <!-- Bảng Check-in 3 Ca Giao Trong Ngày Hôm Nay -->
                    <div class="sub-shifts-grid">
                        <!-- Ca Sáng -->
                        <div class="shift-mini-card ${morningDoneTime ? 'is-done' : ''} ${isMorningSkipped ? 'is-skipped' : ''}">
                            <div>
                                <div class="shift-mini-header">
                                    <span class="shift-mini-title">🌅 Ca Sáng</span>
                                    <span class="shift-mini-time">${escapeHtml(s.breakfastTime)}</span>
                                </div>
                                ${isMorningSkipped ? `
                                    <div style="color:#94A3B8; font-size:0.86rem; font-style:italic; padding:12px 0;">Khách không nhận bữa sáng</div>
                                ` : `
                                    <div class="shift-mini-dish">${escapeHtml(morningMeal.name)}</div>
                                    <div class="shift-mini-macro">🔥 ${morningMeal.calories} Kcal • ${morningMeal.protein}g Protein</div>
                                `}
                            </div>
                            ${isMorningSkipped ? `
                                <span class="shift-skipped-badge">— Không nhận ca —</span>
                            ` : (morningDoneTime ? `
                                <span class="shift-done-badge">✓ Đã giao (${morningDoneTime})</span>
                            ` : `
                                <button class="btn-shift-done" onclick="checkinSubscriptionShift('${s.id}', 'morning')">
                                    ✓ Giao xong ca sáng
                                </button>
                            `)}
                        </div>

                        <!-- Ca Trưa -->
                        <div class="shift-mini-card ${lunchDoneTime ? 'is-done' : ''} ${isLunchSkipped ? 'is-skipped' : ''}">
                            <div>
                                <div class="shift-mini-header">
                                    <span class="shift-mini-title">☀️ Ca Trưa</span>
                                    <span class="shift-mini-time">${escapeHtml(s.lunchTime)}</span>
                                </div>
                                ${isLunchSkipped ? `
                                    <div style="color:#94A3B8; font-size:0.86rem; font-style:italic; padding:12px 0;">Khách không nhận bữa trưa</div>
                                ` : `
                                    <div class="shift-mini-dish">${escapeHtml(lunchMeal.name)}</div>
                                    <div class="shift-mini-macro">🔥 ${lunchMeal.calories} Kcal • ${lunchMeal.protein}g Protein</div>
                                `}
                            </div>
                            ${isLunchSkipped ? `
                                <span class="shift-skipped-badge">— Không nhận ca —</span>
                            ` : (lunchDoneTime ? `
                                <span class="shift-done-badge">✓ Đã giao (${lunchDoneTime})</span>
                            ` : `
                                <button class="btn-shift-done" onclick="checkinSubscriptionShift('${s.id}', 'lunch')">
                                    ✓ Giao xong ca trưa
                                </button>
                            `)}
                        </div>

                        <!-- Ca Tối -->
                        <div class="shift-mini-card ${dinnerDoneTime ? 'is-done' : ''} ${isDinnerSkipped ? 'is-skipped' : ''}">
                            <div>
                                <div class="shift-mini-header">
                                    <span class="shift-mini-title">🌙 Ca Tối</span>
                                    <span class="shift-mini-time">${escapeHtml(s.dinnerTime)}</span>
                                </div>
                                ${isDinnerSkipped ? `
                                    <div style="color:#94A3B8; font-size:0.86rem; font-style:italic; padding:12px 0;">Khách không nhận bữa tối</div>
                                ` : `
                                    <div class="shift-mini-dish">${escapeHtml(dinnerMeal.name)}</div>
                                    <div class="shift-mini-macro">🔥 ${dinnerMeal.calories} Kcal • ${dinnerMeal.protein}g Protein</div>
                                `}
                            </div>
                            ${isDinnerSkipped ? `
                                <span class="shift-skipped-badge">— Không nhận ca —</span>
                            ` : (dinnerDoneTime ? `
                                <span class="shift-done-badge">✓ Đã giao (${dinnerDoneTime})</span>
                            ` : `
                                <button class="btn-shift-done" onclick="checkinSubscriptionShift('${s.id}', 'dinner')">
                                    ✓ Giao xong ca tối
                                </button>
                            `)}
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }
}

function claimSubscription(subId) {
    const claimedMap = getClaimedSubscriptions();
    claimedMap[subId] = {
        claimedAt: new Date().toISOString(),
        driverName: document.getElementById('sidebar-name') ? document.getElementById('sidebar-name').innerText : 'Tài xế NutriBite'
    };
    saveClaimedSubscriptions(claimedMap);

    const list = normalizeSubscriptionsList();
    const sub = list.find(s => s.id === subId);
    const subName = sub ? sub.planName : 'Gói ăn dinh dưỡng';
    const custName = sub ? sub.customerName : 'khách hàng';

    if (typeof showToast === 'function') {
        showToast(`🤝 Bạn đã nhận phụ trách trọn gói "${subName}" của khách ${custName}!`, 'success');
    } else {
        alert(`Bạn đã nhận phụ trách trọn gói "${subName}"!`);
    }

    renderSubscriptions();
    if (typeof updateStatsDashboard === 'function') updateStatsDashboard();
    if (typeof renderWalletData === 'function') renderWalletData();
}

function checkinSubscriptionShift(subId, shiftKey) {
    const completedShifts = getCompletedSubShifts();
    const timeStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    completedShifts[`${subId}_${shiftKey}`] = timeStr;
    saveCompletedSubShifts(completedShifts);

    const shiftNames = { morning: 'Ca Sáng', lunch: 'Ca Trưa', dinner: 'Ca Tối' };
    const shiftLabel = shiftNames[shiftKey] || 'Ca giao';

    if (typeof showToast === 'function') {
        showToast(`✓ Đã giao xong [${shiftLabel}]! Thù lao +15.000 đ đã được cộng vào ví tài xế.`, 'success');
    } else {
        alert(`Đã hoàn tất giao [${shiftLabel}]! +15.000đ đã được cộng vào ví.`);
    }

    renderSubscriptions();
    if (typeof updateStatsDashboard === 'function') updateStatsDashboard();
    if (typeof renderWalletData === 'function') renderWalletData();
}

function openSubscriptionDetailModal(subId) {
    const list = normalizeSubscriptionsList();
    const sub = list.find(s => s.id === subId);
    if (!sub) return;

    const modal = document.getElementById('subscription-detail-modal');
    if (!modal) return;

    const titleEl = document.getElementById('sub-modal-title');
    const subtitleEl = document.getElementById('sub-modal-subtitle');
    const bodyEl = document.getElementById('sub-modal-body');
    const quickActionsEl = document.getElementById('sub-modal-quick-actions');

    if (titleEl) titleEl.innerText = `📋 Hợp Đồng & Lộ Trình Gói Ăn: ${sub.code}`;
    if (subtitleEl) subtitleEl.innerText = `${sub.planName} • Khách hàng: ${sub.customerName} (${sub.phone})`;

    // Generate Days Schedule
    let daysHtml = '';
    const totalDays = sub.durationDays || 7;
    for (let day = 1; day <= totalDays; day++) {
        const isToday = day === 1;
        const isPast = day < 1;
        const statusBadge = isToday 
            ? `<span style="background:#ECFDF5; color:#047857; font-weight:800; font-size:0.75rem; padding:3px 8px; border-radius:6px; border:1px solid #A7F3D0;">⏳ Hôm nay</span>`
            : (isPast 
                ? `<span style="background:#F1F5F9; color:#475569; font-weight:700; font-size:0.75rem; padding:3px 8px; border-radius:6px;">✓ Đã giao</span>`
                : `<span style="background:#F8FAFC; color:#64748B; font-weight:700; font-size:0.75rem; padding:3px 8px; border-radius:6px;">📅 Sắp tới</span>`);

        const mMeal = getMealInfo(day - 1, 'morning');
        const lMeal = getMealInfo(day - 1, 'lunch');
        const dMeal = getMealInfo(day - 1, 'dinner');

        daysHtml += `
            <div class="sub-timeline-card ${isToday ? 'is-today' : ''}">
                <div style="min-width:110px;">
                    <strong style="display:block; font-size:0.92rem; color:#0F172A;">Ngày ${day} / ${totalDays}</strong>
                    <div style="font-size:0.78rem; color:#64748B; margin-top:2px;">Khẩu phần dinh dưỡng</div>
                    <div style="margin-top:6px;">${statusBadge}</div>
                </div>
                <div style="flex:1; display:grid; grid-template-columns:repeat(3, 1fr); gap:12px; font-size:0.84rem;">
                    <div style="background:#FEF3C7; padding:8px 10px; border-radius:10px; color:#92400E;">
                        <strong>🌅 Sáng (${sub.breakfastTime}):</strong>
                        <div style="margin-top:2px; font-weight:600;">${escapeHtml(mMeal.name)}</div>
                        <div style="font-size:0.74rem; opacity:0.85;">${mMeal.calories} Kcal</div>
                    </div>
                    <div style="background:#EFF6FF; padding:8px 10px; border-radius:10px; color:#1E40AF;">
                        <strong>☀️ Trưa (${sub.lunchTime}):</strong>
                        <div style="margin-top:2px; font-weight:600;">${escapeHtml(lMeal.name)}</div>
                        <div style="font-size:0.74rem; opacity:0.85;">${lMeal.calories} Kcal</div>
                    </div>
                    <div style="background:#F3E8FF; padding:8px 10px; border-radius:10px; color:#6B21A8;">
                        <strong>🌙 Tối (${sub.dinnerTime}):</strong>
                        <div style="margin-top:2px; font-weight:600;">${escapeHtml(dMeal.name)}</div>
                        <div style="font-size:0.74rem; opacity:0.85;">${dMeal.calories} Kcal</div>
                    </div>
                </div>
            </div>
        `;
    }

    if (bodyEl) {
        bodyEl.innerHTML = `
            <!-- Hợp Đồng Giao Gói Bento -->
            <div class="modal-contract-box">
                <div class="contract-group">
                    <h5>👤 THÔNG TIN KHÁCH HÀNG & ĐỊA ĐIỂM</h5>
                    <div class="contract-row">
                        <span>Họ và tên:</span>
                        <strong>${escapeHtml(sub.customerName)}</strong>
                    </div>
                    <div class="contract-row">
                        <span>Số điện thoại:</span>
                        <strong><a href="tel:${sub.phone}" style="color:#059669; text-decoration:none;">📞 ${sub.phone}</a></strong>
                    </div>
                    <div class="contract-row">
                        <span>Địa chỉ nhận:</span>
                        <strong>📍 ${escapeHtml(sub.address)}</strong>
                    </div>
                    <div class="contract-row">
                        <span>Ghi chú khẩu vị:</span>
                        <strong style="color:#D97706;">📝 ${escapeHtml(sub.userNote)}</strong>
                    </div>
                </div>

                <div class="contract-group">
                    <h5>📑 HỢP ĐỒNG GIAO NHẬN & TÀI CHÍNH</h5>
                    <div class="contract-row">
                        <span>Tên gói ăn:</span>
                        <strong style="color:#10B981;">${escapeHtml(sub.planName)}</strong>
                    </div>
                    <div class="contract-row">
                        <span>Thời lượng & Số bữa:</span>
                        <strong>${sub.durationDays} ngày (${sub.durationDays * 3} suất ăn)</strong>
                    </div>
                    <div class="contract-row">
                        <span>Phương thức TT:</span>
                        <strong>${escapeHtml(sub.paymentMethod)}</strong>
                    </div>
                    <div class="contract-row">
                        <span>Thu COD bữa đầu:</span>
                        <strong style="color:${sub.codAmount > 0 ? '#E11D48' : '#059669'};">${sub.codAmount > 0 ? sub.codAmount.toLocaleString('vi-VN') + ' đ' : '0 đ (Đã thanh toán QR)'}</strong>
                    </div>
                    <div class="contract-row">
                        <span>Tổng thù lao Shipper:</span>
                        <strong style="color:#059669; font-size:1.05rem;">+${sub.driverFee.toLocaleString('vi-VN')} đ</strong>
                    </div>
                </div>
            </div>

            <!-- Bảng Lịch Trình Từng Ngày -->
            <div>
                <h4 style="font-size:1.05rem; font-weight:800; color:#0F172A; margin-bottom:10px;">
                    📅 Lịch Trình & Thực Đơn Chi Tiết Từng Ngày (${sub.durationDays} Ngày)
                </h4>
                <div style="display:flex; flex-direction:column; gap:8px;">
                    ${daysHtml}
                </div>
            </div>
        `;
    }

    if (quickActionsEl) {
        quickActionsEl.innerHTML = `
            ${sub.phone ? `
                <a href="tel:${sub.phone}" class="btn-quick-chip chip-call" style="padding:9px 16px; font-size:0.88rem;">
                    📞 Gọi khách (${sub.phone})
                </a>
            ` : ''}
            <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(sub.address)}" target="_blank" class="btn-quick-chip chip-nav" style="padding:9px 16px; font-size:0.88rem;">
                🗺️ Xem chỉ đường trên bản đồ
            </a>
        `;
    }

    modal.style.display = 'flex';
}

function closeSubscriptionDetailModal() {
    const modal = document.getElementById('subscription-detail-modal');
    if (modal) modal.style.display = 'none';
}

// ==========================================
// 6. TAB 3: BẢN ĐỒ TUYẾN ĐƯỜNG (LEAFLET.JS)
// ==========================================
function initLeafletMapIfNeeded() {
    if (leafletMap) {
        leafletMap.invalidateSize();
        return;
    }

    const mapEl = document.getElementById('delivery-leaflet-map');
    if (!mapEl) return;

    try {
        leafletMap = L.map('delivery-leaflet-map', {
            zoomControl: true,
            scrollWheelZoom: true
        }).setView(KITCHEN_COORDS, 13);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; OpenStreetMap | NutriBite Delivery Da Nang'
        }).addTo(leafletMap);

        mapMarkersGroup = L.layerGroup().addTo(leafletMap);
        renderMapStops();
    } catch(err) {
        console.error('Error initializing Leaflet map:', err);
    }
}

function renderMapStops() {
    if (!leafletMap || !mapMarkersGroup) {
        initLeafletMapIfNeeded();
        return;
    }

    mapMarkersGroup.clearLayers();
    stopMarkersMap.clear();
    if (activeRouteLine) {
        leafletMap.removeLayer(activeRouteLine);
        activeRouteLine = null;
    }

    // 1. Add Kitchen Central Marker
    const kitchenIcon = L.divIcon({
        className: 'kitchen-pin',
        html: `
            <div style="background:#10B981; color:#fff; width:44px; height:44px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:22px; box-shadow:0 6px 20px rgba(16,185,129,0.5); border:3px solid #fff;">
                🍳
            </div>
        `,
        iconSize: [44, 44],
        iconAnchor: [22, 22]
    });

    L.marker(KITCHEN_COORDS, { icon: kitchenIcon })
        .addTo(mapMarkersGroup)
        .bindPopup(`
            <div style="font-family:'Inter',sans-serif; padding:4px;">
                <h4 style="font-size:1.05rem; font-weight:800; color:#0F172A; margin-bottom:4px;">Trạm Bếp NutriBite Central</h4>
                <p style="font-size:0.85rem; color:#64748B; margin-bottom:6px;">123 Nguyễn Văn Linh, Quận Hải Châu, TP. Đà Nẵng</p>
                <span style="background:#ECFDF5; color:#059669; font-weight:700; font-size:0.78rem; padding:2px 8px; border-radius:6px;">🟢 Điểm Xuất Phát & Lấy Món</span>
            </div>
        `);

    // 2. Add Customer Stops Markers
    const stopsListEl = document.getElementById('map-stops-list');
    if (!stopsListEl) return;

    if (allSchedules.length === 0) {
        stopsListEl.innerHTML = `
            <div style="text-align:center; padding:2rem; color:#94A3B8; font-size:0.9rem;">
                Không có đơn hàng nào cần giao lúc này.
            </div>
        `;
        return;
    }

    let stopsHtml = '';
    const coordGroups = new Map();

    // Gom nhóm các đơn trùng tọa độ / địa chỉ
    allSchedules.forEach((s) => {
        const coords = getCustomerCoordinates(s);
        const coordKey = `${coords[0].toFixed(4)},${coords[1].toFixed(4)}`;
        if (!coordGroups.has(coordKey)) {
            coordGroups.set(coordKey, { coords, orders: [] });
        }
        coordGroups.get(coordKey).orders.push(s);
    });

    let groupIndex = 0;
    coordGroups.forEach((group) => {
        groupIndex += 1;
        const { coords, orders } = group;
        const dist = calculateHaversineKm(coords);
        const firstOrder = orders[0];
        const cleanedAddr = cleanAddress(firstOrder.address);
        const isGroupSelected = orders.some(o => activeSelectedScheduleId === o.id);
        const pinLabel = orders.length > 1 ? `${orders.length} đơn` : `${groupIndex}`;
        const pinWidth = orders.length > 1 ? 52 : 34;

        const customerIcon = L.divIcon({
            className: 'customer-pin',
            html: `
                <div style="background:${isGroupSelected ? '#0F172A' : '#EF4444'}; color:#fff; min-width:${pinWidth}px; height:34px; padding:0 8px; border-radius:999px; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:12.5px; box-shadow:0 4px 14px rgba(239,68,68,0.45); border:2.5px solid #fff; white-space:nowrap;">
                    ${pinLabel}
                </div>
            `,
            iconSize: [pinWidth, 34],
            iconAnchor: [pinWidth / 2, 17]
        });

        const popupOrdersHtml = orders.map(s => {
            const isPaid = (s.paymentStatus || '').toLowerCase() === 'paid';
            const codText = isPaid ? '0 đ (Đã thanh toán QR)' : Number(s.totalAmount || 0).toLocaleString('vi-VN') + ' đ (Thu COD)';
            return `
                <div style="padding:6px 0; border-top:1px dashed #E2E8F0;">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <strong style="color:#0F172A; font-size:0.9rem;">#DH${String(s.orderId).padStart(5, '0')}</strong>
                        <span style="font-size:0.78rem; font-weight:700; color:${isPaid ? '#059669' : '#E11D48'};">${codText}</span>
                    </div>
                    <div style="font-size:0.82rem; color:#334155;">👤 ${escapeHtml(s.customerName || 'Khách Hàng')}</div>
                </div>
            `;
        }).join('');

        const marker = L.marker(coords, { icon: customerIcon })
            .addTo(mapMarkersGroup)
            .bindPopup(`
                <div style="font-family:'Inter',sans-serif; min-width:230px; max-height:260px; overflow-y:auto; padding:4px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                        <strong style="color:#0F172A; font-size:0.95rem;">${orders.length > 1 ? `📍 Điểm giao (${orders.length} đơn)` : `#DH${String(firstOrder.orderId).padStart(5, '0')}`}</strong>
                        <span style="background:#ECFDF5; color:#059669; font-size:0.75rem; font-weight:700; padding:2px 6px; border-radius:4px;">~${dist} km</span>
                    </div>
                    <div style="font-size:0.8rem; color:#64748B; margin-bottom:6px; line-height:1.3;">📍 ${escapeHtml(cleanedAddr)}</div>
                    ${popupOrdersHtml}
                    <div style="display:flex; gap:6px; margin-top:8px;">
                        ${firstOrder.phone ? `<a href="tel:${firstOrder.phone}" style="background:#ECFDF5; color:#059669; padding:4px 8px; border-radius:6px; text-decoration:none; font-size:0.78rem; font-weight:700;">📞 Gọi</a>` : ''}
                        <button type="button" onclick="drawRouteToStop(${firstOrder.id})" style="background:#0F172A; color:#fff; border:none; padding:4px 10px; border-radius:6px; cursor:pointer; font-size:0.78rem; font-weight:700;">🛣️ Lộ Trình</button>
                    </div>
                </div>
            `);

        marker.on('click', () => {
            selectStopOnMap(firstOrder.id);
        });

        orders.forEach((s) => {
            stopMarkersMap.set(s.id, { marker, coords, data: s });
        });
    });

    allSchedules.forEach((s, idx) => {
        const coords = getCustomerCoordinates(s);
        const cleanedAddr = cleanAddress(s.address);
        const isPaid = (s.paymentStatus || '').toLowerCase() === 'paid';
        const codText = isPaid ? '0 đ (Đã thanh toán QR)' : Number(s.totalAmount || 0).toLocaleString('vi-VN') + ' đ (Thu COD)';
        const dist = calculateHaversineKm(coords);
        const isSelected = activeSelectedScheduleId === s.id;

        stopsHtml += `
            <div class="map-stop-item ${isSelected ? 'selected' : ''}" id="map-stop-item-${s.id}" onclick="selectStopOnMap(${s.id})">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                    <span style="font-weight:900; color:#0F172A; font-size:0.92rem;">
                        <span style="background:#EF4444; color:#fff; padding:2px 6px; border-radius:6px; font-size:0.75rem; margin-right:4px;">#${idx + 1}</span>
                        #DH${String(s.orderId).padStart(5, '0')}
                    </span>
                    <span style="font-size:0.8rem; font-weight:700; color:#059669; background:#ECFDF5; padding:2px 6px; border-radius:6px;">~${dist} km</span>
                </div>
                <div style="font-size:0.86rem; font-weight:700; color:#334155; margin-bottom:2px;">
                    👤 ${escapeHtml(s.customerName || 'Khách Hàng')} ${s.phone ? `• <a href="tel:${s.phone}" style="color:#059669; text-decoration:none;">📞 ${s.phone}</a>` : ''}
                </div>
                <div style="font-size:0.8rem; color:#64748B; margin-bottom:6px; line-height:1.3;">
                    📍 ${escapeHtml(cleanedAddr)}
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.8rem; border-top:1px dashed #E2E8F0; padding-top:6px;">
                    <span style="font-weight:700; color:${isPaid ? '#059669' : '#E11D48'};">${codText}</span>
                    <span style="color:#2563EB; font-weight:600;">Xem Tuyến ↗</span>
                </div>
            </div>
        `;
    });

    stopsListEl.innerHTML = stopsHtml;
}

function selectStopOnMap(scheduleId) {
    activeSelectedScheduleId = scheduleId;
    
    // Update active highlight in left list
    document.querySelectorAll('.map-stop-item').forEach(el => el.classList.remove('selected'));
    const itemEl = document.getElementById('map-stop-item-' + scheduleId);
    if (itemEl) {
        itemEl.classList.add('selected');
        itemEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    drawRouteToStop(scheduleId);
}

function drawRouteToStop(scheduleId) {
    const entry = stopMarkersMap.get(scheduleId);
    if (!entry || !leafletMap) return;

    const { marker, coords, data } = entry;

    // Remove old route polyline
    if (activeRouteLine) {
        leafletMap.removeLayer(activeRouteLine);
    }

    // Draw green route line from Kitchen Central to customer coordinates
    activeRouteLine = L.polyline([KITCHEN_COORDS, coords], {
        color: '#10B981',
        weight: 4,
        opacity: 0.85,
        dashArray: '8, 8',
        lineCap: 'round'
    }).addTo(leafletMap);

    // Zoom and open popup
    leafletMap.flyTo(coords, 15, { duration: 0.8 });
    setTimeout(() => {
        marker.openPopup();
    }, 400);
}

function focusKitchenOnMap() {
    if (!leafletMap) return;
    leafletMap.flyTo(KITCHEN_COORDS, 14, { duration: 0.8 });
}

function fitAllMapStops() {
    if (!leafletMap || stopMarkersMap.size === 0) return;
    const allPoints = [KITCHEN_COORDS];
    stopMarkersMap.forEach(e => allPoints.push(e.coords));
    const bounds = L.latLngBounds(allPoints);
    leafletMap.fitBounds(bounds, { padding: [50, 50] });
}

// ==========================================
// 7. TAB 4: THU NHẬP & VÍ TÀI XẾ (WALLET)
// ==========================================
let currentWalletFilter = 'all';

function renderWalletData() {
    // 1. Phân tích các đơn hàng đã hoàn thành trong ngày
    const completedOrders = allSchedules.filter(s => {
        const st = (s.status || '').toLowerCase();
        const ost = (s.orderStatus || '').toLowerCase();
        return st === 'completed' || st === 'đã giao' || ost === 'completed';
    });

    // 2. Tính tiền mặt COD đang giữ cần nộp về Bếp
    let totalCodCash = 0;
    let codOrdersCount = 0;
    completedOrders.forEach(s => {
        const isPaid = (s.paymentStatus || '').toLowerCase() === 'paid' || (s.note && (s.note.includes('VietQR') || s.note.includes('VNPay')));
        if (!isPaid) {
            totalCodCash += Number(s.totalAmount || 0);
            codOrdersCount++;
        }
    });

    const remittedCod = Number(localStorage.getItem('shipper_remitted_cod') || 0);
    const remainingCod = Math.max(0, totalCodCash - remittedCod);

    // 3. Tính số dư ví thu nhập có thể rút (cộng chính xác tiền công động của từng đơn)
    const baseBalance = 4250000; // Số dư cơ sở từ các ca trước
    const totalWithdrawn = Number(localStorage.getItem('shipper_withdrawn_amount') || 0);
    const subShiftsCount = typeof getCompletedSubShiftsCount === 'function' ? getCompletedSubShiftsCount() : 0;
    const totalCompletedCombined = completedOrders.length + subShiftsCount;
    const deliveryEarnedToday = completedOrders.reduce((sum, s) => {
        return sum + calculateShipperFee(estimateDistance(s.orderId), s.deliveryTime).totalFee;
    }, 0);
    const earnedToday = deliveryEarnedToday + (subShiftsCount * 15000);
    const bonusEarned = totalCompletedCombined >= 10 ? 50000 : 0;
    const currentBalance = Math.max(0, baseBalance + earnedToday + bonusEarned - totalWithdrawn);

    // Cập nhật Thẻ 1: Số dư ví thu nhập
    const elWithdrawable = document.getElementById('wallet-withdrawable-balance');
    const elWithdrawableDesc = document.getElementById('wallet-withdrawable-desc');
    if (elWithdrawable) elWithdrawable.innerText = currentBalance.toLocaleString('vi-VN') + ' đ';
    if (elWithdrawableDesc) {
        elWithdrawableDesc.innerHTML = `Đã cộng: <strong style="color:#10B981;">+${earnedToday.toLocaleString('vi-VN')}đ</strong> (${totalCompletedCombined} lượt giao hôm nay) + Thưởng tuần`;
    }

    // Cập nhật Thẻ 2: Tiền mặt COD đang giữ
    const elCod = document.getElementById('wallet-cod-cash');
    const elCodDesc = document.getElementById('wallet-cod-desc');
    if (elCod) elCod.innerText = remainingCod.toLocaleString('vi-VN') + ' đ';
    if (elCodDesc) {
        elCodDesc.innerText = `Đã thu từ ${codOrdersCount} đơn COD hôm nay ${remittedCod > 0 ? `(Đã nộp: ${remittedCod.toLocaleString('vi-VN')}đ)` : ''}`;
    }

    // Cập nhật Thẻ 3: Thưởng hiệu suất ngày
    const target = 10;
    const completedCount = totalCompletedCombined;
    const percent = Math.min(100, Math.round((completedCount / target) * 100));

    const elBonusTitle = document.getElementById('wallet-bonus-title');
    const elBonusFill = document.getElementById('bonus-progress-fill');
    const elBonusText = document.getElementById('bonus-progress-text');

    if (elBonusTitle) {
        elBonusTitle.innerText = completedCount >= target 
            ? '🎉 Đã đạt thưởng +50.000đ!' 
            : `Hoàn thành ${completedCount}/${target} đơn`;
    }
    if (elBonusFill) {
        elBonusFill.style.width = percent + '%';
    }
    if (elBonusText) {
        elBonusText.innerText = completedCount >= target
            ? `Xuất sắc! Đã hoàn thành 100% KPI ca hôm nay`
            : `Tiến độ: ${completedCount}/${target} đơn (${percent}%)`;
    }

    // 4. Render Bảng lịch sử giao dịch cuốc xe
    renderWalletHistoryTable(completedOrders);
}

function filterWalletHistory(type) {
    currentWalletFilter = type;
    document.querySelectorAll('.wallet-history-card .filter-tab').forEach(b => {
        b.classList.remove('active');
    });
    const activeBtn = document.getElementById('wallet-filter-' + type);
    if (activeBtn) activeBtn.classList.add('active');

    const completedOrders = allSchedules.filter(s => {
        const st = (s.status || '').toLowerCase();
        const ost = (s.orderStatus || '').toLowerCase();
        return st === 'completed' || st === 'đã giao' || ost === 'completed';
    });

    renderWalletHistoryTable(completedOrders);
}

function renderWalletHistoryTable(completedOrders) {
    const tbody = document.getElementById('wallet-history-tbody');
    if (!tbody) return;

    let displayOrders = completedOrders;

    if (currentWalletFilter === 'cod') {
        displayOrders = completedOrders.filter(s => {
            const isPaid = (s.paymentStatus || '').toLowerCase() === 'paid' || (s.note && (s.note.includes('VietQR') || s.note.includes('VNPay')));
            return !isPaid;
        });
    } else if (currentWalletFilter === 'paid') {
        displayOrders = completedOrders.filter(s => {
            const isPaid = (s.paymentStatus || '').toLowerCase() === 'paid' || (s.note && (s.note.includes('VietQR') || s.note.includes('VNPay')));
            return isPaid;
        });
    }

    if (displayOrders.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" style="text-align:center; padding:3rem; color:#94A3B8;">
                    <span style="font-size:2rem; display:block; margin-bottom:8px;">🧾</span>
                    Chưa có cuốc xe nào trong danh mục này.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = displayOrders.map(s => {
        const isPaid = (s.paymentStatus || '').toLowerCase() === 'paid' || (s.note && (s.note.includes('VietQR') || s.note.includes('VNPay')));
        const time = s.deliveryTime ? new Date(String(s.deliveryTime).replace(' ', 'T')).toLocaleTimeString('vi-VN', { hour:'2-digit', minute:'2-digit' }) : 'Hôm nay';
        const cleanedAddr = cleanAddress(s.address);
        const codAmount = Number(s.totalAmount || 0).toLocaleString('vi-VN') + ' đ';
        const feeInfo = calculateShipperFee(estimateDistance(s.orderId), s.deliveryTime);

        return `
            <tr>
                <td><strong style="color:#0F172A; font-weight:900;">#DH${String(s.orderId).padStart(5, '0')}</strong></td>
                <td><span style="color:#64748B; font-weight:600;">${time}</span></td>
                <td>
                    <div style="font-weight:700; color:#0F172A;">👤 ${escapeHtml(s.customerName || 'Khách Hàng')}</div>
                    <div style="font-size:0.8rem; color:#64748B; line-height:1.3; margin-top:2px;">📍 ${escapeHtml(cleanedAddr)}</div>
                </td>
                <td>
                    ${isPaid ? `
                        <span style="background:#ECFDF5; color:#059669; font-weight:700; font-size:0.82rem; padding:3px 8px; border-radius:6px; display:inline-block;">
                            ✓ 0 đ (Đã thanh toán QR)
                        </span>
                    ` : `
                        <span style="background:#FFF1F2; color:#E11D48; font-weight:800; font-size:0.84rem; padding:3px 8px; border-radius:6px; display:inline-block;">
                            💵 Thu COD: ${codAmount}
                        </span>
                    `}
                </td>
                <td>
                    <strong style="color:#059669; font-size:0.95rem;">+${feeInfo.totalFee.toLocaleString('vi-VN')} đ</strong>
                    <div style="font-size:0.74rem; color:#64748B; margin-top:2px;">${feeInfo.subtitle}</div>
                </td>
                <td>
                    <span style="background:#ECFDF5; color:#059669; font-weight:800; font-size:0.8rem; padding:4px 9px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                        <span>✓</span> Đã cộng vào ví
                    </span>
                </td>
            </tr>
        `;
    }).join('');
}

// ------------------------------------------
// XỬ LÝ RÚT TIỀN VỀ NGÂN HÀNG (MODAL)
// ------------------------------------------
function openWithdrawModal() {
    const elWithdrawable = document.getElementById('wallet-withdrawable-balance');
    const currentBalanceText = elWithdrawable ? elWithdrawable.innerText : '4.250.000 đ';
    
    const modalBalanceEl = document.getElementById('modal-withdraw-balance');
    if (modalBalanceEl) modalBalanceEl.innerText = currentBalanceText;

    // Lấy thông tin ngân hàng từ cài đặt
    const bankName = document.getElementById('b_bank') ? document.getElementById('b_bank').value.split(' - ')[0] : 'MB Bank';
    const bankAccount = document.getElementById('b_account') ? document.getElementById('b_account').value : '090588219999';
    const bankHolder = document.getElementById('b_holder') ? document.getElementById('b_holder').value : 'NGUYEN VAN GIAO';
    
    const bankInfoEl = document.getElementById('modal-bank-info');
    if (bankInfoEl) {
        bankInfoEl.innerText = `${bankName} • ${bankAccount} • ${bankHolder}`;
    }

    const input = document.getElementById('withdraw-amount-input');
    if (input) input.value = '';

    const modal = document.getElementById('withdraw-modal');
    if (modal) modal.style.display = 'flex';
}

function closeWithdrawModal() {
    const modal = document.getElementById('withdraw-modal');
    if (modal) modal.style.display = 'none';
}

function setWithdrawAmount(val) {
    const input = document.getElementById('withdraw-amount-input');
    if (!input) return;
    
    if (val === 'max') {
        const elWithdrawable = document.getElementById('wallet-withdrawable-balance');
        const num = parseInt((elWithdrawable ? elWithdrawable.innerText : '0').replace(/\D/g, '')) || 0;
        input.value = num;
    } else {
        input.value = val;
    }
}

function submitWithdrawal() {
    const input = document.getElementById('withdraw-amount-input');
    const amount = parseInt(input ? input.value : 0) || 0;

    const elWithdrawable = document.getElementById('wallet-withdrawable-balance');
    const currentBalance = parseInt((elWithdrawable ? elWithdrawable.innerText : '0').replace(/\D/g, '')) || 0;

    if (amount < 50000) {
        alert('Số tiền rút tối thiểu là 50.000 đ!');
        return;
    }
    if (amount > currentBalance) {
        alert('Số tiền rút vượt quá số dư khả dụng hiện tại!');
        return;
    }

    // Ghi nhận rút tiền
    const currentWithdrawn = Number(localStorage.getItem('shipper_withdrawn_amount') || 0);
    localStorage.setItem('shipper_withdrawn_amount', (currentWithdrawn + amount).toString());

    closeWithdrawModal();

    if (typeof showToast === 'function') {
        showToast(`✓ Yêu cầu rút ${amount.toLocaleString('vi-VN')}đ thành công! Tiền sẽ được chuyển về tài khoản ngân hàng trong 15-30 phút.`, 'success');
    } else {
        alert(`Yêu cầu rút ${amount.toLocaleString('vi-VN')}đ thành công! Tiền sẽ về tài khoản ngân hàng của bạn.`);
    }

    renderWalletData();
}

// ------------------------------------------
// XỬ LÝ ĐỐI SOÁT & NỘP TIỀN COD (MODAL)
// ------------------------------------------
function openCodModal() {
    const elCod = document.getElementById('wallet-cod-cash');
    const codText = elCod ? elCod.innerText : '0 đ';
    const codNum = parseInt(codText.replace(/\D/g, '')) || 0;

    const modalCodEl = document.getElementById('modal-cod-amount');
    if (modalCodEl) modalCodEl.innerText = codText;

    const qrImg = document.getElementById('cod-qr-image');
    if (qrImg) {
        qrImg.src = `https://api.vietqr.io/image/970422-02363889999-compact.png?amount=${codNum}&addInfo=NOP%20COD%20DRV8821&accountName=NUTRIBITE%20CENTRAL`;
    }

    const modal = document.getElementById('cod-modal');
    if (modal) modal.style.display = 'flex';
}

function closeCodModal() {
    const modal = document.getElementById('cod-modal');
    if (modal) modal.style.display = 'none';
}

function switchCodMethod(method) {
    const tabQr = document.getElementById('btn-cod-tab-qr');
    const tabCash = document.getElementById('btn-cod-tab-cash');
    const viewQr = document.getElementById('cod-method-qr');
    const viewCash = document.getElementById('cod-method-cash');

    if (tabQr && tabCash && viewQr && viewCash) {
        if (method === 'qr') {
            tabQr.classList.add('active');
            tabCash.classList.remove('active');
            viewQr.style.display = 'block';
            viewCash.style.display = 'none';
        } else {
            tabCash.classList.add('active');
            tabQr.classList.remove('active');
            viewCash.style.display = 'block';
            viewQr.style.display = 'none';
        }
    }
}

function submitCodRemittance() {
    // Tính tổng COD của tất cả đơn hoàn thành
    const completedOrders = allSchedules.filter(s => {
        const st = (s.status || '').toLowerCase();
        const ost = (s.orderStatus || '').toLowerCase();
        return st === 'completed' || st === 'đã giao' || ost === 'completed';
    });

    let totalCodCash = 0;
    completedOrders.forEach(s => {
        const isPaid = (s.paymentStatus || '').toLowerCase() === 'paid' || (s.note && (s.note.includes('VietQR') || s.note.includes('VNPay')));
        if (!isPaid) {
            totalCodCash += Number(s.totalAmount || 0);
        }
    });

    localStorage.setItem('shipper_remitted_cod', totalCodCash.toString());
    closeCodModal();

    if (typeof showToast === 'function') {
        showToast('✓ Đã xác nhận hoàn tất nộp tiền mặt COD về Trạm Bếp NutriBite Central!', 'success');
    } else {
        alert('Đã xác nhận hoàn tất nộp tiền COD về Bếp NutriBite!');
    }

    renderWalletData();
}

// ==========================================
// 8. TAB 5: HỒ SƠ & PHƯƠNG TIỆN (SETTINGS)
// ==========================================
function getDriverInitials(fullName) {
    const parts = String(fullName || 'NB').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'NB';
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function toggleShipperDropdown() {
    const dd = document.getElementById('shipper-switcher-dropdown');
    if (dd) dd.style.display = dd.style.display === 'none' ? 'block' : 'none';
}
window.toggleShipperDropdown = toggleShipperDropdown;

function applySelectedShipperUI(shipper) {
    if (!shipper) return;
    const name = shipper.name || 'Trần Thanh Tâm';
    const roleLabel = shipper.roleLabel || 'Đối tác Giao hàng NutriBite';
    const plate = shipper.plate || '43-C1 882.19';
    const initials = getDriverInitials(name);

    const sidebarName = document.getElementById('sidebar-name');
    const sidebarRole = document.getElementById('sidebar-role');
    const sidebarPlate = document.getElementById('sidebar-plate');
    const sidebarAvatar = document.getElementById('sidebar-avatar');

    if (sidebarName) sidebarName.innerText = name;
    if (sidebarRole) sidebarRole.innerText = roleLabel;
    if (sidebarPlate) sidebarPlate.innerText = plate;
    if (sidebarAvatar) sidebarAvatar.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(initials)}&background=10B981&color=fff&bold=true`;

    const sFullname = document.getElementById('s_fullname');
    const sPhone = document.getElementById('s_phone');
    const sEmail = document.getElementById('s_email');
    const vPlate = document.getElementById('v_plate');
    if (sFullname) sFullname.value = name;
    if (sPhone && shipper.phone) sPhone.value = shipper.phone;
    if (sEmail && shipper.email) sEmail.value = shipper.email;
    if (vPlate) vPlate.value = plate;

    renderShipperSwitcherList();
}

function renderShipperSwitcherList() {
    const dd = document.getElementById('shipper-switcher-dropdown');
    if (!dd) return;
    dd.innerHTML = availableShippers.map(s => {
        const isCurrent = Number(s.id) === Number(selectedShipperId);
        return `
            <button type="button" onclick="switchActiveShipper(${s.id})" style="width:100%; text-align:left; background:${isCurrent ? 'rgba(16,185,129,0.2)' : 'transparent'}; color:${isCurrent ? '#34D399' : '#E2E8F0'}; border:none; border-radius:8px; padding:7px 9px; font-size:0.78rem; font-weight:${isCurrent ? '800' : '600'}; cursor:pointer; display:block; margin-bottom:2px;">
                <div>${isCurrent ? '✓ ' : ''}${escapeHtml(s.name)}</div>
                <div style="font-size:0.7rem; color:#94A3B8;">${escapeHtml(s.roleLabel || 'Shipper')} • ${escapeHtml(s.plate || '')}</div>
            </button>
        `;
    }).join('');
}

async function switchActiveShipper(newId) {
    const numId = Number(newId);
    const target = availableShippers.find(s => Number(s.id) === numId);
    if (!target) return;

    selectedShipperId = numId;
    sessionStorage.setItem('selectedShipperId', String(numId));
    try {
        const url = new URL(window.location.href);
        url.searchParams.set('shipperId', String(numId));
        window.history.replaceState({}, '', url.toString());
    } catch (e) {}

    const dd = document.getElementById('shipper-switcher-dropdown');
    if (dd) dd.style.display = 'none';

    applySelectedShipperUI(target);
    await loadDeliverySchedules(false);
    if (typeof renderWalletData === 'function') renderWalletData();
    if (typeof showToast === 'function') {
        showToast(`⇄ Đã chuyển sang tài xế ${target.name} (${target.plate})`, 'info');
    }
}
window.switchActiveShipper = switchActiveShipper;

async function loadProfile() {
    let name = 'Trần Thanh Tâm';
    let phone = '0901234569';
    let email = 'giaohang@nutribite.vn';
    let loggedInRole = '';
    let loggedInUserId = null;

    const token = typeof getToken === 'function' ? getToken() : null;
    if (token) {
        try {
            const payload = JSON.parse(atob(token.split('.')[1]));
            loggedInRole = payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] || '';
            loggedInUserId = Number(payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'] || 0) || null;
            name = payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] || name;
            email = payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'] || email;
        } catch(err) {}
    }

    isAdminOrManager = (loggedInRole === 'Admin' || loggedInRole === 'Manager');
    const switcherWrap = document.getElementById('shipper-switcher-wrap');

    if (isAdminOrManager) {
        try {
            const overview = await apiFetch('/Admin/staff-overview');
            availableShippers = Array.isArray(overview?.shippers) ? overview.shippers : [];
        } catch (e) {
            availableShippers = [];
        }

        if (availableShippers.length > 0) {
            const urlParams = new URLSearchParams(window.location.search);
            const urlShipperId = Number(urlParams.get('shipperId') || 0);
            const sessionShipperId = Number(sessionStorage.getItem('selectedShipperId') || 0);

            let chosen = availableShippers.find(s => Number(s.id) === urlShipperId)
                || availableShippers.find(s => Number(s.id) === sessionShipperId)
                || availableShippers[0];

            selectedShipperId = Number(chosen.id);
            sessionStorage.setItem('selectedShipperId', String(selectedShipperId));
            if (switcherWrap) switcherWrap.style.display = 'block';
            applySelectedShipperUI(chosen);
            return;
        }
    }

    // Nếu Shipper tự đăng nhập: Khóa đúng tài khoản đang đăng nhập
    if (switcherWrap) switcherWrap.style.display = 'none';
    selectedShipperId = loggedInUserId;

    try {
        const profile = await apiFetch('/Profile/me');
        if (profile.fullName) name = profile.fullName;
        if (profile.phone) phone = profile.phone;
        if (profile.email) email = profile.email;
    } catch(e) {}

    if (!name || /growviet/i.test(name)) {
        name = 'Trần Thanh Tâm';
    }

    const plateMap = {
        4: '43-C1 882.19',
        'shipper2@nutribite.vn': '43-D1 567.89',
        'shipper3@nutribite.vn': '43-K2 312.45'
    };
    const plate = plateMap[loggedInUserId] || plateMap[email] || '43-C1 882.19';

    applySelectedShipperUI({
        id: loggedInUserId,
        name: name,
        phone: phone,
        email: email,
        plate: plate,
        roleLabel: loggedInUserId === 4 ? 'Shipper trưởng' : 'Đối tác Giao hàng NutriBite'
    });

    // Đọc thông tin phương tiện & ngân hàng từ localStorage nếu có
    const savedCustom = localStorage.getItem('nutribite_driver_custom_settings');
    if (savedCustom) {
        try {
            const data = JSON.parse(savedCustom);
            if (data.vehicleType && document.getElementById('v_type')) document.getElementById('v_type').value = data.vehicleType;
            if (data.vehiclePlate && document.getElementById('v_plate')) document.getElementById('v_plate').value = data.vehiclePlate;
            if (data.vehicleColor && document.getElementById('v_color')) document.getElementById('v_color').value = data.vehicleColor;
            if (data.workArea && document.getElementById('s_area')) document.getElementById('s_area').value = data.workArea;
            if (data.bankName && document.getElementById('b_bank')) document.getElementById('b_bank').value = data.bankName;
            if (data.bankAccount && document.getElementById('b_account')) document.getElementById('b_account').value = data.bankAccount;
            if (data.bankHolder && document.getElementById('b_holder')) document.getElementById('b_holder').value = data.bankHolder;
            if (data.bankBranch && document.getElementById('b_branch')) document.getElementById('b_branch').value = data.bankBranch;
        } catch(err) {}
    }
}

async function saveDriverSettings(event) {
    if (event) event.preventDefault();

    const fullName = document.getElementById('s_fullname') ? document.getElementById('s_fullname').value.trim() : '';
    const phone = document.getElementById('s_phone') ? document.getElementById('s_phone').value.trim() : '';

    const vehicleType = document.getElementById('v_type') ? document.getElementById('v_type').value.trim() : 'Honda AirBlade 125cc';
    const vehiclePlate = document.getElementById('v_plate') ? document.getElementById('v_plate').value.trim() : '43-C1 882.19';
    const vehicleColor = document.getElementById('v_color') ? document.getElementById('v_color').value.trim() : 'Đen Nhám';
    const workArea = document.getElementById('s_area') ? document.getElementById('s_area').value : 'Hải Châu - Thanh Khê - Sơn Trà, TP. Đà Nẵng';

    const bankName = document.getElementById('b_bank') ? document.getElementById('b_bank').value : 'MB Bank - Ngân hàng TMCP Quân Đội';
    const bankAccount = document.getElementById('b_account') ? document.getElementById('b_account').value.trim() : '090588219999';
    const bankHolder = document.getElementById('b_holder') ? document.getElementById('b_holder').value.trim().toUpperCase() : 'NGUYEN VAN GIAO';
    const bankBranch = document.getElementById('b_branch') ? document.getElementById('b_branch').value.trim() : 'Chi nhánh Đà Nẵng';

    // 1. Lưu Profile lên Backend API
    try {
        await apiFetch('/Profile/me', 'PUT', { fullName, phone });
    } catch(err) {
        console.warn('API /Profile/me updated locally:', err.message);
    }

    // 2. Lưu Phương Tiện & Ngân Hàng vào localStorage
    const customData = {
        vehicleType,
        vehiclePlate,
        vehicleColor,
        workArea,
        bankName,
        bankAccount,
        bankHolder,
        bankBranch
    };
    localStorage.setItem('nutribite_driver_custom_settings', JSON.stringify(customData));

    // Cập nhật giao diện Sidebar
    const sidebarName = document.getElementById('sidebar-name');
    const sidebarAvatar = document.getElementById('sidebar-avatar');
    if (sidebarName) sidebarName.innerText = fullName;
    if (sidebarAvatar) sidebarAvatar.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=10B981&color=fff&bold=true`;

    if (typeof showToast === 'function') {
        showToast('✓ Cập nhật hồ sơ tài xế và thông tin phương tiện thành công!', 'success');
    } else {
        alert('Cập nhật hồ sơ tài xế và thông tin phương tiện thành công!');
    }
}

// Xử lý đổi mật khẩu
const passwordForm = document.getElementById('passwordForm');
if (passwordForm) {
    passwordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const pass = document.getElementById('p_pass').value;
        if (!pass || pass.length < 6) {
            alert('Mật khẩu mới phải có tối thiểu 6 ký tự!');
            return;
        }
        try {
            await apiFetch('/Profile/password', 'PUT', pass);
            if (typeof showToast === 'function') {
                showToast('✓ Đổi mật khẩu tài khoản thành công!', 'success');
            } else {
                alert('Đổi mật khẩu thành công!');
            }
            passwordForm.reset();
        } catch(err) { alert('Lỗi: ' + err.message); }
    });
}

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
