// ============================================================================
// NUTRIBITE MANAGER POS & TABLE FLOOR MAP CONTROLLER (STANDALONE)
// ============================================================================
let posTablesCache = [];
let posCurrentArea = 'ALL';

function getManagerInitials(fullName) {
    const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'QL';
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
}

function applyManagerHeaderProfile(fullName, role) {
    const isAdmin = String(role || '').toLowerCase() === 'admin';
    const nameEl = document.getElementById('manager-user-name');
    const roleEl = document.getElementById('manager-user-role');
    const badgeEl = document.getElementById('manager-role-badge');
    const avatarEl = document.getElementById('manager-avatar-initials');

    const displayName = fullName || (isAdmin ? 'Quản trị viên NutriBite' : 'Quản lý NutriBite');
    if (nameEl) nameEl.innerText = displayName;
    if (roleEl) roleEl.innerText = isAdmin ? 'Quản trị viên (POS)' : 'Quản lý vận hành tại quán';
    if (badgeEl) badgeEl.innerText = isAdmin ? 'ADMIN' : 'MANAGER';
    if (avatarEl) avatarEl.innerText = getManagerInitials(displayName);
}

async function initManagerAuth() {
    const token = typeof getToken === 'function' ? getToken() : (localStorage.getItem('nutribite_token') || localStorage.getItem('gw_token') || localStorage.getItem('token'));
    if (!token) {
        window.location.replace('/login.html');
        return false;
    }

    try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        const role = payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] || '';
        if (role !== 'Manager' && role !== 'Admin') {
            posToast('Bạn không có quyền truy cập Cổng Quản Lý POS!', 'error');
            setTimeout(() => window.location.replace('/index.html'), 900);
            return false;
        }

        let fullName = payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] || '';
        try {
            const storedUser = JSON.parse(localStorage.getItem('nutribite_user') || 'null');
            if (storedUser && storedUser.fullName) fullName = storedUser.fullName;
        } catch (e) {}

        applyManagerHeaderProfile(fullName, role);

        try {
            const me = await apiFetch('/Profile/me');
            if (me && me.fullName) {
                applyManagerHeaderProfile(me.fullName, role);
            }
        } catch (e) {}

        return true;
    } catch (err) {
        window.location.replace('/login.html');
        return false;
    }
}

function managerLogout() {
    if (typeof window.logout === 'function') {
        window.logout();
        return;
    }
    localStorage.removeItem('nutribite_token');
    localStorage.removeItem('nutribite_user');
    localStorage.removeItem('admin_session');
    localStorage.removeItem('gw_token');
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    sessionStorage.clear();
    window.location.replace('/login.html');
}

document.addEventListener('DOMContentLoaded', async () => {
    const ok = await initManagerAuth();
    if (ok) {
        await loadPosTables();
    }
});

function posToast(msg, type = 'success') {
    if (typeof showToast === 'function') {
        showToast(msg, type);
        return;
    }
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    const bg = type === 'error' ? '#EF4444' : (type === 'warning' ? '#F59E0B' : '#10B981');
    toast.style.cssText = `background:${bg};color:#fff;padding:12px 18px;border-radius:12px;font-weight:700;font-size:0.88rem;box-shadow:0 8px 20px rgba(0,0,0,0.18);`;
    toast.innerText = msg;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
}

function posFormatMoney(amount) {
    if (typeof formatMoney === 'function') return formatMoney(amount || 0);
    return Number(amount || 0).toLocaleString('vi-VN') + ' đ';
}

function posFormatElapsed(dateStr) {
    if (!dateStr) return 'Vừa mở bàn';
    const dt = new Date(dateStr);
    if (isNaN(dt.getTime())) return 'Đang ngồi';
    const diffMin = Math.max(0, Math.floor((Date.now() - dt.getTime()) / 60000));
    if (diffMin < 1) return 'Vừa mở bàn';
    if (diffMin < 60) return `${diffMin} phút`;
    const h = Math.floor(diffMin / 60);
    const m = diffMin % 60;
    return `${h}g ${m}p`;
}

async function loadPosTables() {
    const grid = document.getElementById('pos-tables-grid');
    if (!grid) return;

    try {
        const data = await apiFetch('/Tables');
        posTablesCache = Array.isArray(data) ? data : [];
        updatePosSummaryPills();
        renderPosTablesGrid();
        await loadPosTakeawayOrders();
    } catch (err) {
        posToast(err?.message || 'Không thể tải danh sách bàn từ máy chủ.', 'error');
        grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:40px;color:#EF4444;font-weight:700;">Lỗi tải sơ đồ bàn. Vui lòng thử lại.</div>`;
    }
}

function updatePosSummaryPills() {
    const total = posTablesCache.length;
    const available = posTablesCache.filter(t => t.status === 'Available' && !t.mergedWithTableId).length;
    const occupied = posTablesCache.filter(t => t.status === 'Occupied').length;
    const reserved = posTablesCache.filter(t => t.status === 'Reserved').length;

    const elTotal = document.getElementById('pos-count-total');
    const elAvail = document.getElementById('pos-count-available');
    const elOcc = document.getElementById('pos-count-occupied');
    const elRes = document.getElementById('pos-count-reserved');

    if (elTotal) elTotal.innerText = total;
    if (elAvail) elAvail.innerText = available;
    if (elOcc) elOcc.innerText = occupied;
    if (elRes) elRes.innerText = reserved;
}

function filterPosArea(area, btn) {
    posCurrentArea = area || 'ALL';
    document.querySelectorAll('.pos-area-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    renderPosTablesGrid();
}

function renderPosTablesGrid() {
    const grid = document.getElementById('pos-tables-grid');
    if (!grid) return;

    const filtered = posCurrentArea === 'ALL'
        ? posTablesCache
        : posTablesCache.filter(t => (t.area || '') === posCurrentArea);

    if (filtered.length === 0) {
        grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:40px;color:var(--text-muted);font-weight:600;">Không có bàn nào trong khu vực này.</div>`;
        return;
    }

    grid.innerHTML = filtered.map(t => {
        const status = t.status || 'Available';
        const statusClass = status === 'Occupied' ? 'status-occupied' : (status === 'Reserved' ? 'status-reserved' : 'status-available');
        const seatLabel = `${t.effectiveCapacity || t.capacity} ghế`;
        const isMergedSub = !!t.mergedWithTableId;
        const hasSubTables = Array.isArray(t.mergedSubTables) && t.mergedSubTables.length > 0;

        let badgeHtml = `<span class="pos-status-badge available">🟢 Trống</span>`;
        if (status === 'Occupied') badgeHtml = `<span class="pos-status-badge occupied">🔴 Đang phục vụ</span>`;
        else if (status === 'Reserved') badgeHtml = `<span class="pos-status-badge reserved">🟡 Đặt trước</span>`;

        let mergeBadgeHtml = '';
        if (isMergedSub) {
            mergeBadgeHtml = `<div class="pos-merge-badge"><i class="fa-solid fa-link"></i> Đã ghép với ${t.mergedWithTableNumber || 'Bàn chính'}</div>`;
        } else if (hasSubTables) {
            const subNames = t.mergedSubTables.map(s => s.tableNumber).join(', ');
            mergeBadgeHtml = `<div class="pos-merge-badge"><i class="fa-solid fa-link"></i> Đã ghép với ${subNames}</div>`;
        }

        let bodyHtml = '';
        let footerHtml = '';

        if (isMergedSub) {
            bodyHtml = `
                <div class="pos-table-meta-row">
                    <span style="color:var(--text-muted);"><i class="fa-solid fa-chair"></i> Sức chứa gốc</span>
                    <strong>${t.capacity} ghế</strong>
                </div>
                <div style="font-size:0.82rem;color:#5B21B6;font-weight:600;margin-top:4px;">
                    Đang phục vụ chung cùng <strong>${t.mergedWithTableNumber}</strong>.
                </div>
            `;
            footerHtml = `
                <button type="button" class="pos-btn pos-btn-soft" onclick="unmergeSingleTable(${t.id}, '${(t.tableNumber || '').replace(/'/g, "\\'")}', '${(t.mergedWithTableNumber || 'Bàn chính').replace(/'/g, "\\'")}')">
                    <i class="fa-solid fa-link-slash"></i> Tách khỏi ${t.mergedWithTableNumber}
                </button>
            `;
        } else if (status === 'Occupied') {
            const ord = t.activeOrder;
            const orderCode = ord ? ord.orderCode : 'Đang ngồi';
            const totalText = ord ? posFormatMoney(ord.totalAmount) : '0 đ';
            const elapsedText = ord ? posFormatElapsed(ord.createdAt) : 'Mới mở bàn';
            const itemCountText = ord ? `${ord.itemCount} món` : 'Chưa gọi món';

            bodyHtml = `
                <div class="pos-table-meta-row">
                    <span style="color:var(--text-muted);">Mã đơn: <strong style="color:var(--dark);">${orderCode}</strong></span>
                    <span style="color:var(--text-muted);"><i class="fa-regular fa-clock"></i> ${elapsedText}</span>
                </div>
                <div class="pos-table-meta-row">
                    <span style="color:var(--text-muted);">${seatLabel} • ${itemCountText}</span>
                    <strong style="color:#DC2626;font-size:1rem;">${totalText}</strong>
                </div>
                <div style="display:flex;gap:8px;margin-top:4px;">
                    <button type="button" class="pos-btn pos-btn-soft" style="padding:5px 8px;font-size:0.76rem;" onclick="openTransferTableModal(${t.id})">
                        <i class="fa-solid fa-right-left"></i> Chuyển bàn
                    </button>
                    ${hasSubTables ? `
                        <button type="button" class="pos-btn pos-btn-soft" style="padding:5px 8px;font-size:0.76rem;" onclick="openUnmergeTableModal(${t.id})">
                            <i class="fa-solid fa-link-slash"></i> Tách bàn
                        </button>
                    ` : ''}
                </div>
            `;
            footerHtml = `
                <button type="button" class="pos-btn pos-btn-emerald" onclick="openTablePosOrder(${t.id})">
                    🍽️ Gọi thêm món
                </button>
                <button type="button" class="pos-btn pos-btn-dark" onclick="openTableCheckoutModal(${t.id})">
                    💳 Thanh toán
                </button>
            `;
        } else if (status === 'Reserved') {
            const res = t.upcomingReservation;
            bodyHtml = `
                <div class="pos-table-meta-row">
                    <span style="color:var(--text-muted);"><i class="fa-solid fa-user"></i> Khách hẹn</span>
                    <strong>${res ? res.customerName : 'Khách đặt bàn'}</strong>
                </div>
                <div class="pos-table-meta-row">
                    <span style="color:var(--text-muted);"><i class="fa-solid fa-phone"></i> ${res && res.customerPhone ? res.customerPhone : 'Chưa có SĐT'}</span>
                    <span style="color:#B45309;font-weight:800;"><i class="fa-regular fa-clock"></i> ${res ? res.reservationTime : '--:--'} (${res ? res.guestCount : t.capacity} khách)</span>
                </div>
                ${res && res.note ? `<div style="font-size:0.78rem;color:#92400E;background:#FEF3C7;padding:4px 8px;border-radius:8px;">📝 ${res.note}</div>` : ''}
            `;
            footerHtml = `
                <button type="button" class="pos-btn pos-btn-amber" onclick="checkInReservedTable(${t.id})">
                    ✅ Khách nhận bàn
                </button>
            `;
        } else {
            bodyHtml = `
                <div class="pos-table-meta-row">
                    <span style="color:var(--text-muted);"><i class="fa-solid fa-chair"></i> Sức chứa</span>
                    <strong>${seatLabel}</strong>
                </div>
                <div style="font-size:0.8rem;color:#059669;font-weight:600;margin-top:4px;">
                    Bàn sạch sẽ, sẵn sàng đón khách ngay.
                </div>
                ${hasSubTables ? `
                    <button type="button" class="pos-btn pos-btn-soft" style="padding:5px 8px;font-size:0.76rem;margin-top:4px;" onclick="openUnmergeTableModal(${t.id})">
                        <i class="fa-solid fa-link-slash"></i> Tách bàn ghép
                    </button>
                ` : ''}
            `;
            footerHtml = `
                <button type="button" class="pos-btn pos-btn-emerald" onclick="openTablePosOrder(${t.id})">
                    + Mở bàn / Gọi món
                </button>
            `;
        }

        return `
            <div class="pos-table-card ${statusClass}">
                <div>
                    <div class="pos-table-header">
                        <h4 class="pos-table-title">${t.tableNumber}</h4>
                        <span class="pos-table-area-badge">${t.area || 'Khu Tầng 1'}</span>
                    </div>
                    <div>${badgeHtml}</div>
                    ${mergeBadgeHtml}
                </div>
                <div class="pos-table-body">${bodyHtml}</div>
                <div class="pos-table-footer">${footerHtml}</div>
            </div>
        `;
    }).join('');
}

// ============================================================================
// RESERVE TABLE MODAL
// ============================================================================
function openReserveTableModal(preselectedTableId = null) {
    const select = document.getElementById('reserve_table_id');
    const available = posTablesCache.filter(t => t.status === 'Available' && !t.mergedWithTableId);
    if (!select) return;

    if (available.length === 0) {
        posToast('Hiện không còn bàn trống nào để đặt trước.', 'warning');
        return;
    }

    select.innerHTML = available.map(t =>
        `<option value="${t.id}">${t.tableNumber} (${t.area || 'Tầng 1'} • ${t.effectiveCapacity || t.capacity} ghế)</option>`
    ).join('');

    if (preselectedTableId) select.value = String(preselectedTableId);

    const form = document.getElementById('reserveTableForm');
    if (form) form.reset();
    if (preselectedTableId) select.value = String(preselectedTableId);

    const timeInput = document.getElementById('reserve_time');
    if (timeInput && !timeInput.value) timeInput.value = '19:00';

    const modal = document.getElementById('reserveTableModal');
    if (modal) modal.classList.add('show');
}

function closeReserveTableModal() {
    const modal = document.getElementById('reserveTableModal');
    if (modal) modal.classList.remove('show');
}

async function submitReserveTable(e) {
    e.preventDefault();
    const payload = {
        tableId: parseInt(document.getElementById('reserve_table_id').value, 10),
        customerName: document.getElementById('reserve_customer_name').value.trim(),
        customerPhone: document.getElementById('reserve_customer_phone').value.trim(),
        guestCount: parseInt(document.getElementById('reserve_guest_count').value, 10) || 2,
        reservationTime: document.getElementById('reserve_time').value.trim(),
        note: document.getElementById('reserve_note').value.trim()
    };

    try {
        const res = await apiFetch('/Tables/reserve', 'POST', payload);
        posToast(res?.message || 'Đặt bàn trước thành công!');
        closeReserveTableModal();
        await loadPosTables();
    } catch (err) {
        posToast(err?.message || 'Không thể đặt bàn trước.', 'error');
    }
}

// ============================================================================
// CHECK-IN RESERVED TABLE
// ============================================================================
async function checkInReservedTable(tableId) {
    try {
        const res = await apiFetch(`/Tables/checkin/${tableId}`, 'POST');
        posToast(res?.message || 'Khách đã nhận bàn!');
        await loadPosTables();
    } catch (err) {
        posToast(err?.message || 'Lỗi xác nhận nhận bàn.', 'error');
    }
}

// ============================================================================
// MERGE TABLES MODAL & UNMERGE
// ============================================================================
function openMergeTableModal() {
    const mainSelect = document.getElementById('merge_main_table_id');
    if (!mainSelect) return;

    const eligibleMains = posTablesCache.filter(t => !t.mergedWithTableId);
    if (eligibleMains.length < 2) {
        posToast('Cần ít nhất 2 bàn độc lập để thực hiện ghép bàn.', 'warning');
        return;
    }

    mainSelect.innerHTML = eligibleMains.map(t =>
        `<option value="${t.id}">${t.tableNumber} (${t.area || 'Tầng 1'} • ${t.capacity} ghế • ${t.status === 'Occupied' ? 'Đang phục vụ' : 'Trống'})</option>`
    ).join('');

    renderMergeSubChecklist();
    const modal = document.getElementById('mergeTableModal');
    if (modal) modal.classList.add('show');
}

function closeMergeTableModal() {
    const modal = document.getElementById('mergeTableModal');
    if (modal) modal.classList.remove('show');
}

function renderMergeSubChecklist() {
    const mainSelect = document.getElementById('merge_main_table_id');
    const container = document.getElementById('merge_sub_tables_list');
    if (!mainSelect || !container) return;

    const mainId = parseInt(mainSelect.value, 10);
    const subCandidates = posTablesCache.filter(t =>
        t.id !== mainId
        && !t.mergedWithTableId
        && t.status === 'Available'
    );

    if (subCandidates.length === 0) {
        container.innerHTML = `<div style="grid-column:1/-1;color:var(--text-muted);font-size:0.84rem;padding:8px;">Không còn bàn trống nào khả dụng để ghép thêm.</div>`;
    } else {
        container.innerHTML = subCandidates.map(t => `
            <label class="pos-merge-check-item">
                <input type="checkbox" class="merge-sub-cb" value="${t.id}" data-cap="${t.capacity}" onchange="updateMergeCapacityPreview()">
                <span>${t.tableNumber} (${t.capacity} ghế)</span>
            </label>
        `).join('');
    }
    updateMergeCapacityPreview();
}

function updateMergeCapacityPreview() {
    const mainId = parseInt(document.getElementById('merge_main_table_id')?.value || '0', 10);
    const mainTable = posTablesCache.find(t => t.id === mainId);
    const previewEl = document.getElementById('merge_capacity_preview');
    if (!previewEl || !mainTable) return;

    const checked = Array.from(document.querySelectorAll('.merge-sub-cb:checked'));
    const subCap = checked.reduce((sum, cb) => sum + (parseInt(cb.dataset.cap, 10) || 0), 0);
    const mainCap = mainTable.effectiveCapacity || mainTable.capacity || 0;
    const total = mainCap + subCap;

    if (checked.length === 0) {
        previewEl.innerText = `${mainTable.tableNumber} (${mainCap} ghế) — Chọn thêm bàn phụ bên trên`;
    } else {
        previewEl.innerText = `${mainCap} + ${subCap} = Tổng ${total} ghế`;
    }
}

async function submitMergeTables(e) {
    e.preventDefault();
    const mainTableId = parseInt(document.getElementById('merge_main_table_id').value, 10);
    const subTableIds = Array.from(document.querySelectorAll('.merge-sub-cb:checked')).map(cb => parseInt(cb.value, 10));

    if (subTableIds.length === 0) {
        posToast('Vui lòng chọn ít nhất 1 bàn phụ cần ghép.', 'warning');
        return;
    }

    try {
        const res = await apiFetch('/Tables/merge', 'POST', { mainTableId, subTableIds });
        posToast(res?.message || 'Ghép bàn thành công!');
        closeMergeTableModal();
        await loadPosTables();
    } catch (err) {
        posToast(err?.message || 'Không thể ghép bàn.', 'error');
    }
}

async function unmergeSingleTable(subTableId, subTableName, mainTableName) {
    try {
        const res = await apiFetch(`/Tables/unmerge-single/${subTableId}`, 'POST');
        posToast(`✅ ${res?.message || `Đã tách ${subTableName} khỏi ${mainTableName}!`}`);
        await loadPosTables();
    } catch (err) {
        posToast(err?.message || 'Không thể tách bàn.', 'error');
    }
}

function openUnmergeTableModal(mainTableId) {
    const mainTable = posTablesCache.find(t => t.id === mainTableId);
    if (!mainTable) return;
    const subs = mainTable.mergedSubTables || [];
    if (subs.length === 0) {
        posToast(`${mainTable.tableNumber} hiện không có bàn phụ nào đang ghép.`, 'warning');
        return;
    }

    document.getElementById('unmerge_main_table_id').value = String(mainTable.id);
    document.getElementById('unmerge_main_table_label').innerText = `${mainTable.tableNumber} (${mainTable.capacity} ghế gốc • Tổng ${mainTable.effectiveCapacity || mainTable.capacity} ghế)`;
    document.getElementById('unmerge_sub_tables_list').innerHTML = subs.map(s => `
        <label class="pos-merge-check-item">
            <input type="checkbox" class="unmerge-sub-cb" value="${s.id}" checked>
            <span>${s.tableNumber} (${s.capacity} ghế)</span>
        </label>
    `).join('');

    document.getElementById('unmergeTableModal').classList.add('show');
}

function closeUnmergeTableModal() {
    document.getElementById('unmergeTableModal').classList.remove('show');
}

async function submitUnmergeSelected() {
    const mainTableId = parseInt(document.getElementById('unmerge_main_table_id').value, 10);
    const subTableIds = Array.from(document.querySelectorAll('.unmerge-sub-cb:checked')).map(cb => parseInt(cb.value, 10));
    if (subTableIds.length === 0) {
        posToast('Vui lòng tick chọn ít nhất 1 bàn phụ muốn tách.', 'warning');
        return;
    }

    try {
        const res = await apiFetch('/Tables/unmerge-selected', 'POST', { mainTableId, subTableIds });
        posToast(`✅ ${res?.message || 'Đã tách các bàn phụ đã chọn!'}`);
        closeUnmergeTableModal();
        await loadPosTables();
    } catch (err) {
        posToast(err?.message || 'Không thể tách bàn.', 'error');
    }
}

async function submitUnmergeAll() {
    const mainTableId = parseInt(document.getElementById('unmerge_main_table_id').value, 10);
    await unmergeTableGroup(mainTableId);
    closeUnmergeTableModal();
}

async function unmergeTableGroup(mainTableId) {
    try {
        const res = await apiFetch(`/Tables/unmerge-all/${mainTableId}`, 'POST');
        posToast(`✅ ${res?.message || 'Đã tách tất cả bàn phụ thành công!'}`);
        await loadPosTables();
    } catch (err) {
        posToast(err?.message || 'Không thể tách bàn.', 'error');
    }
}

// ============================================================================
// TRANSFER TABLE MODAL
// ============================================================================
function openTransferTableModal(fromTableId = null) {
    const fromSelect = document.getElementById('transfer_from_table_id');
    const toSelect = document.getElementById('transfer_to_table_id');
    if (!fromSelect || !toSelect) return;

    const occupied = posTablesCache.filter(t => t.status === 'Occupied' && !t.mergedWithTableId);
    const available = posTablesCache.filter(t => t.status === 'Available' && !t.mergedWithTableId);

    if (occupied.length === 0) {
        posToast('Không có bàn nào đang phục vụ để chuyển.', 'warning');
        return;
    }
    if (available.length === 0) {
        posToast('Hiện không còn bàn trống nào để chuyển sang.', 'warning');
        return;
    }

    fromSelect.innerHTML = occupied.map(t =>
        `<option value="${t.id}">${t.tableNumber} (${t.area || 'Tầng 1'})</option>`
    ).join('');
    if (fromTableId) fromSelect.value = String(fromTableId);

    toSelect.innerHTML = available.map(t =>
        `<option value="${t.id}">${t.tableNumber} (${t.area || 'Tầng 1'} • ${t.capacity} ghế)</option>`
    ).join('');

    const modal = document.getElementById('transferTableModal');
    if (modal) modal.classList.add('show');
}

function closeTransferTableModal() {
    const modal = document.getElementById('transferTableModal');
    if (modal) modal.classList.remove('show');
}

async function submitTransferTable(e) {
    e.preventDefault();
    const fromTableId = parseInt(document.getElementById('transfer_from_table_id').value, 10);
    const toTableId = parseInt(document.getElementById('transfer_to_table_id').value, 10);

    try {
        const res = await apiFetch('/Tables/transfer', 'POST', { fromTableId, toTableId });
        posToast(res?.message || 'Chuyển bàn thành công!');
        closeTransferTableModal();
        await loadPosTables();
    } catch (err) {
        posToast(err?.message || 'Không thể chuyển bàn.', 'error');
    }
}

// ============================================================================
// POS ORDERING DRAWER (2 COLUMNS) & CHECKOUT FLOW
// ============================================================================
let posFoodsCache = [];
let posMenuCategory = 'ALL';
let posDrawerState = {
    mode: 'DineIn',
    table: null,
    cart: [] // [{ foodId, name, price, calories, protein, carbs, fat, quantity }]
};
let posCheckoutTarget = {
    orderId: null,
    table: null,
    fromDrawer: false
};

async function ensurePosFoodsLoaded() {
    if (posFoodsCache.length > 0) return;
    try {
        const foods = await apiFetch('/Foods');
        posFoodsCache = (Array.isArray(foods) ? foods : []).filter(f => f.isAvailable !== false);
    } catch (err) {
        posToast('Không thể tải thực đơn từ máy chủ.', 'error');
        posFoodsCache = [];
    }
}

async function openTablePosOrder(tableId) {
    const table = posTablesCache.find(t => t.id === tableId);
    if (!table) return;
    await openPosOrderingDrawer({ mode: 'DineIn', table });
}

async function openTakeawayPosOrder() {
    await openPosOrderingDrawer({ mode: 'Takeaway', table: null });
}

async function openPosOrderingDrawer({ mode = 'DineIn', table = null }) {
    await ensurePosFoodsLoaded();

    posDrawerState = {
        mode,
        table,
        cart: []
    };

    const titleEl = document.getElementById('pos-ticket-title');
    const subEl = document.getElementById('pos-ticket-subtitle');
    const transferBtn = document.getElementById('pos-drawer-transfer-btn');
    const takeawayWrap = document.getElementById('pos-takeaway-customer-wrap');
    const existingBanner = document.getElementById('pos-existing-order-banner');

    if (mode === 'Takeaway' || !table) {
        if (subEl) subEl.innerText = 'Đơn mang về tại quầy (Takeaway)';
        if (titleEl) titleEl.innerText = 'Khách mang về';
        if (transferBtn) transferBtn.style.display = 'none';
        if (takeawayWrap) takeawayWrap.style.display = 'block';
        if (existingBanner) existingBanner.style.display = 'none';
    } else {
        const hasSubs = Array.isArray(table.mergedSubTables) && table.mergedSubTables.length > 0;
        const subNames = hasSubs ? ` (Đã ghép ${table.mergedSubTables.map(s => s.tableNumber).join(', ')})` : '';
        if (subEl) subEl.innerText = `${table.area || 'Khu Tầng 1'} • ${table.effectiveCapacity || table.capacity} ghế`;
        if (titleEl) titleEl.innerText = `${table.tableNumber}${subNames}`;
        if (transferBtn) transferBtn.style.display = table.status === 'Occupied' ? 'inline-flex' : 'none';
        if (takeawayWrap) takeawayWrap.style.display = 'none';

        if (existingBanner) {
            if (table.activeOrder) {
                existingBanner.style.display = 'block';
                existingBanner.innerText = `Đơn hiện tại ${table.activeOrder.orderCode}: ${posFormatMoney(table.activeOrder.totalAmount)} (${table.activeOrder.itemCount} món) — Chọn thêm món để cộng dồn.`;
            } else {
                existingBanner.style.display = 'none';
            }
        }
    }

    const noteInput = document.getElementById('pos_kitchen_note');
    if (noteInput) noteInput.value = '';
    const custInput = document.getElementById('pos_takeaway_customer');
    if (custInput) custInput.value = '';

    renderPosMenuGrid();
    renderPosCart();

    const drawer = document.getElementById('posOrderDrawer');
    if (drawer) drawer.classList.add('show');
}

function closePosOrderingDrawer() {
    const drawer = document.getElementById('posOrderDrawer');
    if (drawer) drawer.classList.remove('show');
}

function transferFromPosDrawer() {
    const tId = posDrawerState.table?.id;
    closePosOrderingDrawer();
    openTransferTableModal(tId);
}

function filterPosMenuCategory(cat, btn) {
    posMenuCategory = cat || 'ALL';
    document.querySelectorAll('.pos-cat-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    renderPosMenuGrid();
}

function matchesPosFoodCategory(food, cat) {
    if (cat === 'ALL') return true;
    const text = `${food.categoryName || food.category?.name || ''} ${food.name || ''} ${food.description || ''}`.toLowerCase();
    if (cat === 'breakfast') return text.includes('sáng') || text.includes('yến mạch') || text.includes('trứng') || text.includes('salad') || text.includes('lowcarb');
    if (cat === 'lunch') return text.includes('trưa') || text.includes('cơm') || text.includes('ức gà') || text.includes('bò') || text.includes('highprotein') || text.includes('eatclean');
    if (cat === 'dinner') return text.includes('tối') || text.includes('cá hồi') || text.includes('đậu hũ') || text.includes('quinoa') || text.includes('detox');
    if (cat === 'drink') return text.includes('uống') || text.includes('nước') || text.includes('sinh tố') || text.includes('trà') || text.includes('detox') || text.includes('matcha') || text.includes('sữa');
    return true;
}

function renderPosMenuGrid() {
    const grid = document.getElementById('pos-menu-grid');
    if (!grid) return;

    const kw = (document.getElementById('pos-menu-search')?.value || '').toLowerCase().trim();
    const list = posFoodsCache.filter(f => {
        const matchKw = !kw || (f.name || '').toLowerCase().includes(kw) || (f.description || '').toLowerCase().includes(kw);
        const matchCat = matchesPosFoodCategory(f, posMenuCategory);
        return matchKw && matchCat;
    });

    if (list.length === 0) {
        grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:40px;color:#64748b;font-weight:600;">Không tìm thấy món ăn phù hợp.</div>`;
        return;
    }

    grid.innerHTML = list.map(f => {
        const img = f.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=300&q=80';
        const kcal = f.calories || 420;
        const p = f.protein || 30;
        const c = f.carbs || 35;
        const fat = f.fat || 12;
        return `
            <div class="pos-food-card" onclick="addFoodToPosCart(${f.id})">
                <img src="${img}" alt="${f.name}" onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=300&q=80'">
                <div class="pos-food-name">${f.name}</div>
                <div class="pos-food-macro">🔥 ${kcal} Kcal • P:${p}g | C:${c}g | F:${fat}g</div>
                <div class="pos-food-price">${posFormatMoney(f.price)}</div>
            </div>
        `;
    }).join('');
}

function addFoodToPosCart(foodId) {
    const food = posFoodsCache.find(f => f.id === foodId);
    if (!food) return;

    const existing = posDrawerState.cart.find(item => item.foodId === foodId);
    if (existing) {
        existing.quantity += 1;
    } else {
        posDrawerState.cart.push({
            foodId: food.id,
            name: food.name,
            price: Number(food.price || 0),
            calories: Number(food.calories || 420),
            protein: Number(food.protein || 30),
            carbs: Number(food.carbs || 35),
            fat: Number(food.fat || 12),
            quantity: 1
        });
    }
    renderPosCart();
}

function updatePosCartQty(foodId, delta) {
    const idx = posDrawerState.cart.findIndex(i => i.foodId === foodId);
    if (idx === -1) return;
    posDrawerState.cart[idx].quantity += delta;
    if (posDrawerState.cart[idx].quantity <= 0) {
        posDrawerState.cart.splice(idx, 1);
    }
    renderPosCart();
}

function removeFoodFromPosCart(foodId) {
    posDrawerState.cart = posDrawerState.cart.filter(i => i.foodId !== foodId);
    renderPosCart();
}

function renderPosCart() {
    const listEl = document.getElementById('pos-cart-list');
    if (!listEl) return;

    const existingItems = posDrawerState.table?.activeOrder?.items || [];
    let html = '';

    if (existingItems.length > 0) {
        html += `
            <div style="margin-bottom:6px;">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
                    <span style="font-size:12px;font-weight:800;color:#0F172A;">📋 Món đã gọi trước đó (${existingItems.length} món)</span>
                    <span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:#D1FAE5;color:#065F46;">✓ Đã gửi bếp</span>
                </div>
                <div style="display:flex;flex-direction:column;gap:6px;">
                    ${existingItems.map(item => `
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;background:#F0FDF4;border:1px solid #BBF7D0;border-radius:10px;font-size:12.5px;">
                            <span style="font-weight:700;color:#1E293B;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                ${item.foodName} <strong style="color:#059669;">(x${item.quantity})</strong>
                            </span>
                            <strong style="color:#0F172A;white-space:nowrap;">${posFormatMoney(item.subTotal ?? (item.unitPrice * item.quantity))}</strong>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    if (existingItems.length > 0) {
        html += `
            <div style="font-size:12px;font-weight:800;color:#D97706;margin-top:6px;margin-bottom:2px;">
                ➕ Món gọi thêm lượt này (Chưa gửi bếp)
            </div>
        `;
    }

    if (posDrawerState.cart.length === 0) {
        html += `<div style="text-align:center;padding:20px 12px;color:#94a3b8;font-size:12.5px;font-weight:600;border:1px dashed #cbd5e1;border-radius:10px;">${existingItems.length > 0 ? 'Chọn thêm món ở thực đơn bên trái nếu khách gọi thêm.' : 'Chưa chọn món mới.<br>Bấm vào thẻ món bên trái để thêm vào phiếu.'}</div>`;
    } else {
        html += posDrawerState.cart.map(item => `
            <div class="pos-cart-item">
                <div style="flex:1;min-width:0;">
                    <div style="font-size:13px;font-weight:700;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${item.name}</div>
                    <div style="font-size:12px;color:#059669;font-weight:700;">${posFormatMoney(item.price * item.quantity)}</div>
                </div>
                <div class="pos-qty-ctrl">
                    <button type="button" class="pos-qty-btn" onclick="updatePosCartQty(${item.foodId}, -1)">-</button>
                    <strong style="min-width:20px;text-align:center;font-size:13px;">${item.quantity}</strong>
                    <button type="button" class="pos-qty-btn" onclick="updatePosCartQty(${item.foodId}, 1)">+</button>
                    <button type="button" class="pos-qty-btn" style="color:#EF4444;border-color:#FECACA;background:#FEF2F2;" onclick="removeFoodFromPosCart(${item.foodId})" title="Xóa món này">🗑️</button>
                </div>
            </div>
        `).join('');
    }

    listEl.innerHTML = html;

    const totalCartPrice = posDrawerState.cart.reduce((s, i) => s + i.price * i.quantity, 0);
    const existingTotal = posDrawerState.table?.activeOrder ? Number(posDrawerState.table.activeOrder.totalAmount || 0) : 0;
    const grandTotal = existingTotal + totalCartPrice;

    const oldKcal = existingItems.reduce((s, i) => s + Number(i.calories || 0) * Number(i.quantity || 0), 0);
    const oldP = existingItems.reduce((s, i) => s + Number(i.protein || 0) * Number(i.quantity || 0), 0);
    const oldC = existingItems.reduce((s, i) => s + Number(i.carbs || 0) * Number(i.quantity || 0), 0);
    const oldF = existingItems.reduce((s, i) => s + Number(i.fat || 0) * Number(i.quantity || 0), 0);

    const newKcal = posDrawerState.cart.reduce((s, i) => s + i.calories * i.quantity, 0);
    const newP = posDrawerState.cart.reduce((s, i) => s + i.protein * i.quantity, 0);
    const newC = posDrawerState.cart.reduce((s, i) => s + i.carbs * i.quantity, 0);
    const newF = posDrawerState.cart.reduce((s, i) => s + i.fat * i.quantity, 0);

    const elKcal = document.getElementById('pos-nutri-kcal');
    const elP = document.getElementById('pos-nutri-p');
    const elC = document.getElementById('pos-nutri-c');
    const elF = document.getElementById('pos-nutri-f');
    const elTotal = document.getElementById('pos-ticket-total');

    if (elKcal) elKcal.innerText = Math.round(oldKcal + newKcal);
    if (elP) elP.innerText = `${Math.round(oldP + newP)}g`;
    if (elC) elC.innerText = `${Math.round(oldC + newC)}g`;
    if (elF) elF.innerText = `${Math.round(oldF + newF)}g`;
    if (elTotal) elTotal.innerText = posFormatMoney(grandTotal);
}

async function submitPosOrderToKitchen() {
    if (posDrawerState.cart.length === 0) {
        const hasExisting = (posDrawerState.table?.activeOrder?.items || []).length > 0;
        posToast(hasExisting ? 'Vui lòng chọn thêm món mới trước khi gửi xuống bếp' : 'Vui lòng chọn ít nhất 1 món ăn để gửi xuống Bếp.', 'warning');
        return;
    }

    const payload = {
        tableId: posDrawerState.table ? posDrawerState.table.id : null,
        orderType: posDrawerState.mode,
        customerName: document.getElementById('pos_takeaway_customer')?.value.trim() || null,
        items: posDrawerState.cart.map(i => ({ foodId: i.foodId, quantity: i.quantity })),
        note: document.getElementById('pos_kitchen_note')?.value.trim() || '',
        paymentMethod: 'Unpaid',
        isPaidImmediately: false
    };

    try {
        const res = await apiFetch('/Orders/pos', 'POST', payload);
        posToast(res?.message || 'Đã gửi món xuống Bếp KDS!');
        closePosOrderingDrawer();
        await loadPosTables();
    } catch (err) {
        posToast(err?.message || 'Không thể gửi đơn xuống Bếp.', 'error');
    }
}

function openPosPaymentFromDrawer() {
    const existingOrder = posDrawerState.table?.activeOrder;
    if (posDrawerState.cart.length === 0 && !existingOrder) {
        posToast('Chưa có món ăn nào để thanh toán.', 'warning');
        return;
    }

    const cartTotal = posDrawerState.cart.reduce((s, i) => s + i.price * i.quantity, 0);
    const grandTotal = (existingOrder ? Number(existingOrder.totalAmount || 0) : 0) + cartTotal;

    posCheckoutTarget = {
        orderId: existingOrder ? existingOrder.id : null,
        table: posDrawerState.table,
        fromDrawer: true
    };

    const label = posDrawerState.table ? posDrawerState.table.tableNumber : 'Đơn mang về tại quầy';
    document.getElementById('pos-pay-target-label').innerText = label;
    document.getElementById('pos-pay-total-amount').innerText = posFormatMoney(grandTotal);
    document.getElementById('posCheckoutMethodModal').classList.add('show');
}

function openTableCheckoutModal(tableId) {
    const table = posTablesCache.find(t => t.id === tableId);
    if (!table) return;

    if (!table.activeOrder) {
        posToast(`${table.tableNumber} chưa có món nào được gọi. Hãy bấm "Gọi thêm món" trước.`, 'warning');
        return;
    }

    posCheckoutTarget = {
        orderId: table.activeOrder.id,
        table,
        fromDrawer: false
    };

    document.getElementById('pos-pay-target-label').innerText = `${table.tableNumber} • ${table.activeOrder.orderCode}`;
    document.getElementById('pos-pay-total-amount').innerText = posFormatMoney(table.activeOrder.totalAmount);
    document.getElementById('posCheckoutMethodModal').classList.add('show');
}

function syncPosPayMethodUI() {
    const val = document.querySelector('input[name="posPayMethod"]:checked')?.value || 'Cash';
    const cashBox = document.getElementById('pos-pay-opt-cash');
    const qrBox = document.getElementById('pos-pay-opt-qr');
    if (cashBox) {
        cashBox.style.border = val === 'Cash' ? '2px solid #10b981' : '1px solid #cbd5e1';
        cashBox.style.background = val === 'Cash' ? '#f0fdf4' : '#ffffff';
    }
    if (qrBox) {
        qrBox.style.border = val === 'QR' ? '2px solid #10b981' : '1px solid #cbd5e1';
        qrBox.style.background = val === 'QR' ? '#f0fdf4' : '#ffffff';
    }
}

function closePosCheckoutMethodModal() {
    document.getElementById('posCheckoutMethodModal').classList.remove('show');
}

async function confirmPosCheckout() {
    const methodEl = document.querySelector('input[name="posPayMethod"]:checked');
    const paymentMethod = methodEl ? methodEl.value : 'Cash';

    try {
        let targetOrderId = posCheckoutTarget.orderId;

        if (posCheckoutTarget.fromDrawer && posDrawerState.cart.length > 0) {
            const createPayload = {
                tableId: posDrawerState.table ? posDrawerState.table.id : null,
                orderType: posDrawerState.mode,
                customerName: document.getElementById('pos_takeaway_customer')?.value.trim() || null,
                items: posDrawerState.cart.map(i => ({ foodId: i.foodId, quantity: i.quantity })),
                note: document.getElementById('pos_kitchen_note')?.value.trim() || '',
                paymentMethod: 'Unpaid',
                isPaidImmediately: false
            };
            const created = await apiFetch('/Orders/pos', 'POST', createPayload);
            targetOrderId = created.id;
        }

        if (!targetOrderId) {
            posToast('Không tìm thấy mã đơn hàng để thanh toán.', 'error');
            return;
        }

        const res = await apiFetch(`/Orders/pos-checkout/${targetOrderId}`, 'POST', { paymentMethod });
        posToast(res?.message || 'Thanh toán thành công!');
        closePosCheckoutMethodModal();
        closePosOrderingDrawer();
        await loadPosTables();
        if (typeof loadOrders === 'function') {
            loadOrders();
        }
        if (typeof fetchDashboardStats === 'function') {
            fetchDashboardStats();
        }
    } catch (err) {
        posToast(err?.message || 'Lỗi khi thanh toán đơn tại quầy.', 'error');
    }
}

window.openOrderCheckoutModal = function (orderId, orderCode, totalAmount, label) {
    posCheckoutTarget = {
        orderId,
        table: null,
        fromDrawer: false
    };
    const lblEl = document.getElementById('pos-pay-target-label');
    const amtEl = document.getElementById('pos-pay-total-amount');
    if (lblEl) lblEl.innerText = `${orderCode}${label ? ' • ' + label : ''}`;
    if (amtEl) amtEl.innerText = posFormatMoney(totalAmount || 0);
    document.getElementById('posCheckoutMethodModal').classList.add('show');
};

async function loadPosTakeawayOrders() {
    const listEl = document.getElementById('pos-takeaway-orders-list');
    const countEl = document.getElementById('pos-takeaway-count-badge');
    if (!listEl) return;

    try {
        const orders = await apiFetch('/Orders/all');
        const takeaways = (Array.isArray(orders) ? orders : []).filter(o =>
            String(o.orderType || '').toLowerCase() === 'takeaway'
            && o.orderStatus !== 'Cancelled'
            && (o.orderStatus !== 'Completed' || o.paymentStatus === 'Unpaid')
        );

        if (countEl) countEl.innerText = `${takeaways.length} đơn`;

        if (takeaways.length === 0) {
            listEl.innerHTML = `<div style="grid-column:1/-1;color:#94a3b8;font-size:13px;">Chưa có đơn mang về nào đang chờ xử lý.</div>`;
            return;
        }

        listEl.innerHTML = takeaways.map(o => {
            const orderCode = `#DH${String(o.id).padStart(5, '0')}`;
            const isUnpaid = o.paymentStatus === 'Unpaid';
            const itemsText = (o.items || []).map(i => `${i.quantity}x ${i.foodName}`).join(', ') || 'Món ăn EatClean';
            return `
                <div style="border:1.5px solid ${isUnpaid ? '#FCD34D' : '#A7F3D0'};border-radius:14px;padding:14px;background:${isUnpaid ? '#FFFBEB' : '#F0FDF4'};display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
                    <div>
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                            <strong style="font-size:14px;color:#0F172A;">${orderCode} • ${o.customerName || 'Khách mang về tại quầy'}</strong>
                            <span style="font-size:11.5px;font-weight:700;padding:3px 8px;border-radius:999px;background:${isUnpaid ? '#FEF3C7' : '#D1FAE5'};color:${isUnpaid ? '#92400E' : '#065F46'};">
                                ${isUnpaid ? '⏳ Chưa thu tiền' : '✓ Đã thanh toán'}
                            </span>
                        </div>
                        <div style="font-size:12.5px;color:#475569;margin-top:6px;">${itemsText}</div>
                    </div>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px dashed rgba(148,163,184,0.4);">
                        <strong style="font-size:15px;color:#059669;">${posFormatMoney(o.totalAmount)}</strong>
                        <button type="button" class="pos-btn pos-btn-emerald" style="width:auto;flex:0 0 auto;padding:7px 14px;" onclick="openOrderCheckoutModal(${o.id}, '${orderCode}', ${Number(o.totalAmount || 0)}, '${(o.customerName || 'Khách mang về').replace(/'/g, "\\'")}')">
                            ${isUnpaid ? '💳 Thu tiền & Giao khách' : '✅ Xác nhận đã giao khách'}
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    } catch (err) {
        listEl.innerHTML = `<div style="grid-column:1/-1;color:#EF4444;font-size:13px;">Không thể tải danh sách đơn mang về.</div>`;
    }
}
