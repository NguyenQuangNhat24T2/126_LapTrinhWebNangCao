/**
 * NutriBite - Intelligent AI NutriBot Chat Widget
 * Trợ Lý AI Dinh Dưỡng Thông Minh Tự Động 24/7 (Phản hồi tức thì trên Frontend)
 */

(function () {
    let isChatOpen = false;
    let isBotTyping = false;
    let chatHistory = [];

    // Khởi tạo Chat Widget khi trang web tải xong
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initNutriBotDOM);
    } else {
        initNutriBotDOM();
    }

    function initNutriBotDOM() {
        if (document.getElementById('nb-chat-widget')) return;

        const widgetHtml = `
            <!-- Chat Window -->
            <div id="nb-chat-widget" class="nb-chat-widget">
                <!-- Header -->
                <div class="nb-chat-header">
                    <div class="nb-chat-expert-info">
                        <div class="nb-chat-avatar-icon">
                            🤖
                        </div>
                        <div>
                            <h4>Trợ Lý AI NutriBot</h4>
                            <div class="nb-chat-status">
                                <span class="status-indicator"></span> 🟢 Phản hồi tức thì 24/7 • Tư vấn Macro & Đơn hàng
                            </div>
                        </div>
                    </div>
                    <button type="button" class="nb-chat-btn-close" onclick="closeChatWidget()" title="Thu nhỏ chat">
                        <i class="fa-solid fa-minus"></i>
                    </button>
                </div>

                <!-- Messages Container -->
                <div class="nb-chat-body" id="nb-chat-messages">
                    <div class="nb-chat-welcome">
                        <span class="welcome-icon">🤖</span>
                        <h5>Trợ Lý Dinh Dưỡng NutriBot</h5>
                        <p>Xin chào! Tôi là trợ lý AI thông minh của NutriBite. Tôi luôn sẵn sàng gợi ý thực đơn chuẩn Macro, giải đáp cách tính TDEE và tra cứu thông tin đơn hàng cho bạn tức thì!</p>
                    </div>
                </div>

                <!-- Quick Replies -->
                <div class="nb-chat-quick-replies" id="nb-chat-quick-replies">
                    <button type="button" class="nb-quick-reply-chip" onclick="sendQuickReply('Tư vấn thực đơn giảm mỡ')">
                        🥗 Tư vấn giảm mỡ
                    </button>
                    <button type="button" class="nb-quick-reply-chip" onclick="sendQuickReply('Gợi ý thực đơn tăng cơ')">
                        💪 Thực đơn tăng cơ
                    </button>
                    <button type="button" class="nb-quick-reply-chip" onclick="sendQuickReply('Hỏi về đơn hàng của tôi')">
                        📦 Kiểm tra đơn hàng
                    </button>
                    <button type="button" class="nb-quick-reply-chip" onclick="sendQuickReply('Cách tính Macro chuẩn')">
                        ⚖️ Cách tính Macro
                    </button>
                    <button type="button" class="nb-quick-reply-chip" onclick="sendQuickReply('Chính sách giao hàng & Freeship')">
                        🛵 Phí ship & Giao hàng
                    </button>
                    <button type="button" class="nb-quick-reply-chip" onclick="sendQuickReply('Cách tích điểm NutriPoints')">
                        ⭐ Điểm thưởng PTS
                    </button>
                </div>

                <!-- Input Footer -->
                <form class="nb-chat-footer" id="nb-chat-form" onsubmit="handleSendChatMessage(event)">
                    <input type="text" id="nb-chat-input" class="nb-chat-input" placeholder="Hỏi NutriBot về Macro, thực đơn, đơn hàng..." autocomplete="off">
                    <button type="submit" id="nb-chat-btn-send" class="nb-chat-btn-send" title="Gửi câu hỏi">
                        <i class="fa-solid fa-paper-plane"></i>
                    </button>
                </form>
            </div>

            <!-- Floating Launcher Bubble -->
            <button type="button" id="nb-chat-bubble" class="nb-chat-bubble" onclick="toggleChatWidget()" title="Trò chuyện cùng AI NutriBot">
                <i class="fa-solid fa-robot"></i>
                <span class="nb-chat-bubble-badge" id="nb-chat-unread-badge" style="display: none;">0</span>
            </button>
        `;

        const wrapper = document.createElement('div');
        wrapper.id = 'nb-chat-root';
        wrapper.innerHTML = widgetHtml;
        document.body.appendChild(wrapper);
    }

    // Các hàm điều khiển đóng/mở chat
    window.openChatWidget = function () {
        const widget = document.getElementById('nb-chat-widget');
        const badge = document.getElementById('nb-chat-unread-badge');
        if (!widget) return;

        widget.classList.add('open');
        isChatOpen = true;
        if (badge) badge.style.display = 'none';

        setTimeout(() => {
            const input = document.getElementById('nb-chat-input');
            if (input) input.focus();
            const container = document.getElementById('nb-chat-messages');
            if (container) container.scrollTop = container.scrollHeight;
        }, 150);
    };

    window.closeChatWidget = function () {
        const widget = document.getElementById('nb-chat-widget');
        if (!widget) return;
        widget.classList.remove('open');
        isChatOpen = false;
    };

    window.toggleChatWidget = function () {
        if (isChatOpen) {
            closeChatWidget();
        } else {
            openChatWidget();
        }
    };

    window.sendQuickReply = function (text) {
        const input = document.getElementById('nb-chat-input');
        if (input) input.value = text;
        submitNutriBotMessage();
    };

    window.handleSendChatMessage = function (e) {
        if (e && e.preventDefault) e.preventDefault();
        submitNutriBotMessage();
    };

    function formatSafeAiText(rawText) {
        let safe = escapeHtml(rawText || '');
        safe = safe.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        safe = safe.replace(/`([^`]+)`/g, '<code style="background:rgba(15,23,42,0.06);padding:1px 5px;border-radius:4px;font-size:0.85em;">$1</code>');
        safe = safe.replace(/\r?\n/g, '<br>');
        return safe;
    }

    async function submitNutriBotMessage() {
        if (isBotTyping) return;
        const input = document.getElementById('nb-chat-input');
        const sendBtn = document.getElementById('nb-chat-btn-send');
        if (!input) return;

        const content = input.value.trim();
        if (!content) return;

        input.value = '';
        if (sendBtn) sendBtn.disabled = true;

        // 1. Thêm tin nhắn của User vào khung chat
        appendUserMessage(content);

        // 2. Hiển thị hiệu ứng đang suy nghĩ của NutriBot
        showTypingIndicator();

        try {
            const token = typeof getToken === 'function'
                ? getToken()
                : (localStorage.getItem('nutribite_token') || localStorage.getItem('gw_token') || localStorage.getItem('token'));

            const headers = { 'Content-Type': 'application/json' };
            if (token) headers['Authorization'] = `Bearer ${token}`;

            const res = await fetch('/api/ai-chat/ask', {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    message: content,
                    history: chatHistory.slice(-6)
                })
            });

            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();

            hideTypingIndicator();
            const replyText = data && data.reply ? data.reply : 'Xin lỗi, tôi chưa nhận được phản hồi hợp lệ.';
            chatHistory.push({ role: 'user', text: content });
            chatHistory.push({ role: 'model', text: replyText });
            if (chatHistory.length > 6) chatHistory = chatHistory.slice(-6);

            const modeLabel = (data && data.source === 'gemini' && !data.usedFallback)
                ? '🤖 AI'
                : '⚡ Chế độ cơ bản';
            appendBotMessage(formatSafeAiText(replyText), modeLabel);
        } catch (err) {
            hideTypingIndicator();
            const fallbackHtml = generateBotReply(content);
            appendBotMessage(fallbackHtml, '⚡ Chế độ cơ bản');
        } finally {
            if (sendBtn) sendBtn.disabled = false;
            if (input) input.focus();
        }
    }

    function appendUserMessage(text) {
        const container = document.getElementById('nb-chat-messages');
        if (!container) return;

        const timeStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        const row = document.createElement('div');
        row.className = 'nb-msg-row customer';
        row.innerHTML = `
            <div class="nb-msg-bubble">${escapeHtml(text)}</div>
            <div class="nb-msg-time">${timeStr}</div>
        `;
        container.appendChild(row);
        container.scrollTop = container.scrollHeight;
    }

    function showTypingIndicator() {
        const container = document.getElementById('nb-chat-messages');
        if (!container) return;
        isBotTyping = true;

        const row = document.createElement('div');
        row.className = 'nb-msg-row admin';
        row.id = 'nb-typing-row';
        row.innerHTML = `
            <div class="nb-msg-sender-name">🤖 NutriBot</div>
            <div class="nb-typing-bubble">
                <div class="nb-typing-dots">
                    <span></span><span></span><span></span>
                </div>
                <span class="nb-typing-text">NutriBot đang suy nghĩ...</span>
            </div>
        `;
        container.appendChild(row);
        container.scrollTop = container.scrollHeight;
    }

    function hideTypingIndicator() {
        const row = document.getElementById('nb-typing-row');
        if (row) row.remove();
        isBotTyping = false;
    }

    function appendBotMessage(htmlContent, modeLabel = '') {
        const container = document.getElementById('nb-chat-messages');
        if (!container) return;

        const timeStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        const modeHtml = modeLabel
            ? ` • <span style="font-size:0.72rem; opacity:0.78; font-weight:600;">${escapeHtml(modeLabel)}</span>`
            : '';
        const row = document.createElement('div');
        row.className = 'nb-msg-row admin';
        row.innerHTML = `
            <div class="nb-msg-sender-name">🤖 NutriBot AI</div>
            <div class="nb-msg-bubble">${htmlContent}</div>
            <div class="nb-msg-time">${timeStr}${modeHtml}</div>
        `;
        container.appendChild(row);
        container.scrollTop = container.scrollHeight;
    }

    // =========================================================================
    // BỘ NÃO PHẢN HỒI THÔNG MINH CỦA NUTRIBOT (AI KNOWLEDGE BASE)
    // =========================================================================
    function generateBotReply(rawText) {
        const text = (rawText || '').toLowerCase().trim();

        // 1. KỊCH BẢN: TƯ VẤN THỰC ĐƠN GIẢM MỠ
        if (text.includes('giảm mỡ') || text.includes('giam mo') || text.includes('giảm cân') || text.includes('giam can') || text.includes('thâm hụt') || text.includes('cut')) {
            const metrics = window.currentTdeeMetrics;
            const targetCalo = metrics ? metrics.targetCals : 1600;

            return `
                🥗 <strong>Gợi ý thực đơn thâm hụt calo giảm mỡ an toàn:</strong><br>
                Mục tiêu calo lý tưởng của bạn là khoảng <strong>${targetCalo.toLocaleString('vi-VN')} Kcal/ngày</strong>. NutriBot gợi ý các món ăn giàu đạm, calo vừa phải và tạo cảm giác no lâu:
                <div class="nb-chat-badge-dish">
                    🥗 <strong>Salad Ức Gà Áp Chảo Sốt Mè Rang</strong>
                    <span>🔥 380 Kcal • 42g Protein • 12g Carbs</span>
                </div>
                <div class="nb-chat-badge-dish">
                    🍣 <strong>Cá Hồi Áp Chảo Rau Củ Nướng</strong>
                    <span>🔥 450 Kcal • 36g Protein • 15g Fat tốt</span>
                </div>
                <div class="nb-chat-badge-dish">
                    🍗 <strong>Ức Gà Nướng Mật Ong & Khoai Lang</strong>
                    <span>🔥 390 Kcal • 40g Protein • 28g Carbs chậm</span>
                </div>
                <div class="nb-chat-badge-dish">
                    🥑 <strong>Sinh Tố Bơ Chuối Hạt Chia</strong>
                    <span>🔥 290 Kcal • Giàu chất xơ & Omega-3</span>
                </div>
                <a href="menu.html?calo=${targetCalo}" class="nb-chat-link-btn">
                    <i class="fa-solid fa-utensils"></i> Khám phá thực đơn giảm mỡ ngay →
                </a>
            `;
        }

        // 2. KỊCH BẢN: GỢI Ý THỰC ĐƠN TĂNG CƠ
        if (text.includes('tăng cơ') || text.includes('tang co') || text.includes('tăng cân') || text.includes('tang can') || text.includes('gym') || text.includes('bulk')) {
            return `
                💪 <strong>Gợi ý thực đơn thặng dư calo xây dựng cơ bắp:</strong><br>
                Để phát triển khối cơ nạc, bạn cần lượng Protein từ 1.8g - 2.2g/kg thể trọng. Các món ăn giàu dưỡng chất tối ưu nhất:
                <div class="nb-chat-badge-dish">
                    🥩 <strong>Bò Úc Áp Chảo Măng Tây & Khoai Lang</strong>
                    <span>🔥 550 Kcal • 48g Protein • 38g Carbs</span>
                </div>
                <div class="nb-chat-badge-dish">
                    🍣 <strong>Cơm Gạo Lứt Cá Hồi Na Uy Nướng</strong>
                    <span>🔥 520 Kcal • 38g Protein • 44g Carbs</span>
                </div>
                <div class="nb-chat-badge-dish">
                    🍳 <strong>Set Cơm Gà Nướng Teriyaki Trứng Luộc</strong>
                    <span>🔥 580 Kcal • 45g Protein • 52g Carbs</span>
                </div>
                <a href="menu.html" class="nb-chat-link-btn">
                    <i class="fa-solid fa-dumbbell"></i> Xem các món ăn giàu Protein →
                </a>
            `;
        }

        // 3. KỊCH BẢN: TƯ VẤN THỰC ĐƠN CHUNG / MÓN ĂN / HEALTHY / MENU
        if (text.includes('thực đơn') || text.includes('thuc don') || text.includes('món ăn') || text.includes('mon an') || text.includes('ăn gì') || text.includes('an gi') || text.includes('menu')) {
            return `
                🍱 <strong>Top món ăn Best-Seller chuẩn Macro hôm nay:</strong>
                <div class="nb-chat-badge-dish">
                    🥗 <strong>Salad Ức Gà Áp Chảo Sốt Mè Rang</strong>
                    <span>🔥 380 Kcal • 42g Protein</span>
                </div>
                <div class="nb-chat-badge-dish">
                    🍣 <strong>Cơm Gạo Lứt Cá Hồi Na Uy Nướng</strong>
                    <span>🔥 520 Kcal • 38g Protein</span>
                </div>
                <div class="nb-chat-badge-dish">
                    🥩 <strong>Bò Áp Chảo Măng Tây & Khoai Lang</strong>
                    <span>🔥 490 Kcal • 45g Protein</span>
                </div>
                <a href="menu.html" class="nb-chat-link-btn">
                    <i class="fa-solid fa-utensils"></i> Khám phá toàn bộ thực đơn →
                </a>
            `;
        }

        // 4. KỊCH BẢN: TRA CỨU ĐƠN HÀNG CỦA TÔI
        if (text.includes('đơn hàng') || text.includes('don hang') || text.includes('kiểm tra đơn') || text.includes('kiem tra don') || text.includes('mã đơn') || text.includes('order')) {
            const rawOrders = window.rawOrders || [];
            if (Array.isArray(rawOrders) && rawOrders.length > 0) {
                const latest = rawOrders[0];
                const orderCode = latest.orderCode || `#DH${String(latest.id).padStart(5, '0')}`;
                const itemsCount = (latest.items && latest.items.length) || 1;
                const totalAmount = Number(latest.totalAmount || 0).toLocaleString('vi-VN') + ' đ';

                let statusBadge = 'Đang xử lý';
                const st = (latest.orderStatus || '').toLowerCase();
                if (st.includes('pending') || st.includes('chờ')) statusBadge = '⏳ Chờ xác nhận';
                else if (st.includes('cooking') || st.includes('preparing') || st.includes('bếp') || st.includes('chế biến')) statusBadge = '🍳 Bếp đang chế biến';
                else if (st.includes('delivering') || st.includes('giao')) statusBadge = '🛵 Shipper đang giao hàng';
                else if (st.includes('completed') || st.includes('xong') || st.includes('hoàn tất')) statusBadge = '✅ Đã hoàn tất';
                else if (st.includes('cancel') || st.includes('hủy')) statusBadge = '✕ Đã hủy';

                const addr = latest.deliveryAddress || 'Giao tận nơi theo địa chỉ của bạn';

                return `
                    📦 <strong>Thông tin đơn hàng gần nhất của bạn:</strong><br>
                    • Mã đơn: <strong>${orderCode}</strong><br>
                    • Trạng thái: <strong>${statusBadge}</strong><br>
                    • Quy mô: <strong>${itemsCount} món ăn</strong> (${totalAmount})<br>
                    • Nơi giao: <em>${escapeHtml(addr)}</em><br>
                    <button type="button" class="nb-chat-link-btn" onclick="goToOrdersTab()">
                        <i class="fa-solid fa-box-open"></i> Xem chi tiết trong Lịch sử đơn hàng →
                    </button>
                `;
            } else {
                return `
                    📦 <strong>Tra cứu đơn hàng:</strong><br>
                    Hiện tại bạn chưa có đơn hàng nào đang xử lý trong hệ thống. Đừng để bụng đói nhé! Bạn có thể chọn ngay món ăn chuẩn Macro từ Thực đơn:<br>
                    <a href="menu.html" class="nb-chat-link-btn">
                        <i class="fa-solid fa-utensils"></i> Xem thực đơn & Đặt món ngay →
                    </a>
                `;
            }
        }

        // 5. KỊCH BẢN: CÁCH TÍNH MACRO / TDEE / BMR
        if (text.includes('macro') || text.includes('tdee') || text.includes('bmr') || text.includes('calo') || text.includes('công thức')) {
            return `
                ⚖️ <strong>Tỷ lệ phân bổ Macro vàng tại NutriBite:</strong><br>
                • <strong>30% Đạm (Protein):</strong> Tối ưu hóa phục hồi cơ bắp và giúp no lâu (1g Protein = 4 Kcal).<br>
                • <strong>45% Tinh bột tốt (Carbs):</strong> Nguồn Carb chậm từ gạo lứt, khoai lang giúp duy trì năng lượng bền vững (1g Carb = 4 Kcal).<br>
                • <strong>25% Chất béo tốt (Fat):</strong> Omega-3 từ cá hồi, dầu ô liu và các loại hạt tốt cho tim mạch (1g Fat = 9 Kcal).<br>
                <button type="button" class="nb-chat-link-btn" onclick="goToTdeeTab()">
                    <i class="fa-solid fa-calculator"></i> Mở máy tính TDEE & Macro cá nhân →
                </button>
            `;
        }

        // 6. KỊCH BẢN: PHÍ GIAO HÀNG / FREESHIP / BẢO QUẢN
        if (text.includes('ship') || text.includes('giao hàng') || text.includes('giao hang') || text.includes('bảo quản') || text.includes('bao quan') || text.includes('đóng gói')) {
            return `
                🛵 <strong>Chính sách giao hàng & bảo quản món ăn:</strong><br>
                • <strong>Thời gian giao:</strong> Nhanh chóng trong 30 - 45 phút, đồ ăn luôn giữ được độ nóng hổi.<br>
                • <strong>Freeship:</strong> Miễn phí vận chuyển cho đơn hàng từ <strong>150.000 đ</strong> trở lên.<br>
                • <strong>Hộp sinh học bã mía:</strong> Giữ nhiệt tốt, an toàn tuyệt đối khi quay lò vi sóng (1-2 phút).<br>
                • <strong>Bảo quản:</strong> Khuyên dùng ngay trong vòng 2 giờ hoặc bảo quản ngăn mát tủ lạnh trong 24 giờ.
            `;
        }

        // 7. KỊCH BẢN: TÍCH ĐIỂM NUTRIPOINTS / VOUCHER / ĐỔI QUÀ
        if (text.includes('điểm') || text.includes('diem') || text.includes('pts') || text.includes('voucher') || text.includes('đổi quà') || text.includes('doi qua') || text.includes('khuyến mãi')) {
            return `
                ⭐ <strong>Chương trình tích điểm NutriPoints (PTS):</strong><br>
                • <strong>Tích điểm tự động:</strong> Cứ mỗi <strong>1.000 đ</strong> thanh toán hoàn tất bạn sẽ tích lũy được <strong>1 điểm PTS</strong>.<br>
                • <strong>Đổi quà hấp dẫn:</strong> Dùng điểm PTS để đổi các Voucher giảm giá 20.000 đ, 30.000 đ hoặc 50.000 đ.<br>
                <button type="button" class="nb-chat-link-btn" onclick="triggerOpenVoucherModal()">
                    <i class="fa-solid fa-gift"></i> Đổi Voucher NutriPoints ngay →
                </button>
            `;
        }

        // 8. KỊCH BẢN: CHÀO HỎI / CẢM ƠN
        if (text.includes('chào') || text.includes('chao') || text.includes('hi') || text.includes('hello') || text.includes('cảm ơn') || text.includes('cam on') || text.includes('thank')) {
            return `
                Chào bạn! Rất vui được đồng hành cùng bạn trên hành trình ăn ngon - sống khỏe - chuẩn dáng cùng NutriBite! 🥗✨<br>
                NutriBot có thể giúp gì thêm cho bạn hôm nay không? Bạn hãy bấm các nút gợi ý bên dưới hoặc gõ câu hỏi nhé!
            `;
        }

        // 9. KỊCH BẢN MẶC ĐỊNH (FALLBACK THÔNG MINH)
        return `
            NutriBot đã ghi nhận câu hỏi của bạn! Là trợ lý dinh dưỡng tự động của NutriBite, tôi có thể hỗ trợ bạn tốt nhất với các chủ đề sau:<br>
            • 🥗 Gợi ý món ăn chuẩn Macro theo mục tiêu giảm mỡ hoặc tăng cơ<br>
            • 📦 Tra cứu nhanh tình trạng đơn hàng của bạn<br>
            • ⚖️ Hướng dẫn cách tính TDEE & phân bổ Macro chuẩn khoa học<br>
            • 🛵 Chính sách giao hàng, Freeship và đổi điểm NutriPoints<br>
            <em>Bạn hãy chọn các nút gợi ý nhanh bên dưới để xem phản hồi tức thì nhé! 🥗✨</em>
        `;
    }

    // Các hàm chuyển Tab tiện ích khi bấm nút trong chat
    window.goToOrdersTab = function () {
        if (typeof window.switchProfileTab === 'function') {
            window.switchProfileTab('orders');
        } else {
            window.location.href = 'profile.html?tab=orders';
        }
    };

    window.goToTdeeTab = function () {
        if (typeof window.switchProfileTab === 'function') {
            window.switchProfileTab('tdee');
        } else {
            window.location.href = 'profile.html?tab=tdee';
        }
    };

    window.triggerOpenVoucherModal = function () {
        if (typeof window.openVoucherModal === 'function') {
            window.openVoucherModal();
        } else if (typeof window.switchProfileTab === 'function') {
            window.switchProfileTab('overview');
        } else {
            window.location.href = 'profile.html?tab=overview';
        }
    };

    function escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.innerText = text;
        return div.innerHTML;
    }

})();
