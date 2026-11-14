document.addEventListener('DOMContentLoaded', async () => {
    updateUserMenu();
    await loadTables();
    
    if (getToken()) {
        document.getElementById('my-reservations').style.display = 'block';
        loadMyReservations();
    }
    
    // Set min date to today
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('b_date').setAttribute('min', today);
});

let tablesData = [];

async function loadTables() {
    try {
        tablesData = await apiFetch('/DineIn/tables');
        const map = document.getElementById('table-map');
        map.innerHTML = '';
        
        tablesData.forEach(t => {
            const statusNames = { 'Available': 'Còn trống', 'Reserved': 'Đã đặt', 'Occupied': 'Đang phục vụ', 'Maintenance': 'Bảo trì' };
            const div = document.createElement('div');
            div.className = `table-item ${t.status === 'Maintenance' ? 'status-Maintenance' : ''}`;
            div.innerHTML = `
                <h3>${t.tableNumber}</h3>
                <p>Sức chứa: ${t.capacity} người</p>
                <span class="status-badge status-${t.status}">${statusNames[t.status]}</span>
            `;
            if (t.status !== 'Maintenance') {
                div.onclick = () => selectTable(t.id, t.tableNumber, t.capacity, div);
            }
            map.appendChild(div);
        });
    } catch(e) {
        document.getElementById('table-map').innerHTML = '<p style="color:red">Không thể tải danh sách bàn.</p>';
    }
}

function selectTable(id, name, capacity, el) {
    if (!getToken()) {
        alert('Vui lòng đăng nhập để đặt bàn!');
        window.location.href = 'login.html';
        return;
    }
    
    document.querySelectorAll('.table-item').forEach(i => i.classList.remove('selected'));
    el.classList.add('selected');
    
    document.getElementById('booking-form').style.display = 'block';
    document.getElementById('selected-table-name').innerText = '- ' + name;
    document.getElementById('b_tableId').value = id;
    document.getElementById('b_people').value = capacity;
    document.getElementById('b_people').setAttribute('max', capacity);
}

document.getElementById('reservationForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const dto = {
        tableId: parseInt(document.getElementById('b_tableId').value),
        date: document.getElementById('b_date').value,
        time: document.getElementById('b_time').value + ':00',
        numberOfPeople: parseInt(document.getElementById('b_people').value)
    };
    
    try {
        const res = await apiFetch('/DineIn/reservations', 'POST', dto);
        alert('Đặt bàn thành công!');
        
        // Ask if they want to pre-order food
        if (confirm('Bạn có muốn đặt món trước cho bàn này không?')) {
            localStorage.setItem('activeReservationId', res.reservationId);
            window.location.href = 'menu.html';
        } else {
            document.getElementById('booking-form').style.display = 'none';
            document.querySelectorAll('.table-item').forEach(i => i.classList.remove('selected'));
            loadTables();
            loadMyReservations();
        }
    } catch(err) {
        alert('Lỗi: ' + err.message);
    }
});

async function loadMyReservations() {
    try {
        const res = await apiFetch('/DineIn/reservations/me');
        const container = document.getElementById('reservations-container');
        container.innerHTML = '';
        if(res.length === 0) { container.innerHTML = '<p>Bạn chưa có lịch đặt bàn nào.</p>'; return; }
        
        res.forEach(r => {
            const statusNames = { 'Pending': 'Chờ xác nhận', 'Confirmed': 'Đã xác nhận', 'Occupied': 'Đang ăn', 'Completed': 'Hoàn thành', 'Cancelled': 'Đã hủy' };
            container.innerHTML += `
                <div class="reservation-card">
                    <div>
                        <h3 style="color:var(--primary-color); margin-bottom:0.5rem;">${r.tableName} - ${r.date} ${r.time}</h3>
                        <p>Số người: ${r.numberOfPeople}</p>
                    </div>
                    <div style="text-align:right;">
                        <span class="status-badge" style="background:#e8f5e9; color:#2e7d32; font-size:1rem;">${statusNames[r.status] || r.status}</span>
                        ${r.status === 'Pending' || r.status === 'Confirmed' ? `<br><button onclick="preOrderFood(${r.id})" style="margin-top:0.5rem; padding:0.4rem 0.8rem; background:var(--primary-color); color:#fff; border:none; border-radius:4px; cursor:pointer;">Đặt món trước</button>` : ''}
                    </div>
                </div>
            `;
        });
    } catch(e) { console.error('Error loading reservations'); }
}

function preOrderFood(id) {
    localStorage.setItem('activeReservationId', id);
    window.location.href = 'menu.html';
}

