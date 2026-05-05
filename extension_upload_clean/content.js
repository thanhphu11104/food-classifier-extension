/**
 * content.js - Content Script cho phép vẽ khung chọn và xử lý Selection Mode
 * Chạy trực tiếp trên trang web
 */

let isSelectionMode = false; // Trạng thái Selection Mode
let isSelecting = false; // Đang kéo chuột
let selectionStart = { x: 0, y: 0 }; // Vị trí bắt đầu kéo
let selectionEnd = { x: 0, y: 0 }; // Vị trí kết thúc kéo

let selectionBox = null; // Phần tử khung chọn
let overlay = null; // Phần tử overlay phía sau
let resultPopup = null; // Phần tử popup kết quả
let toolbarElem = null; // Confirm/Cancel toolbar
let detectionBoxElem = null; // Box kết quả từ model
let outsideClickHandler = null; // Handler đóng khi click ra ngoài
let isScrollLocked = false;
let savedScrollY = 0;
let scrollLocking = false;

function preventScrollEvent(e) {
    if (!isSelectionMode) return;
    e.preventDefault();
}

function preventScrollKeys(e) {
    if (!isSelectionMode) return;
    const blockedKeys = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Spacebar'];
    if (blockedKeys.includes(e.key)) {
        e.preventDefault();
    }
}

function lockPageScroll() {
    if (isScrollLocked) return;
    savedScrollY = window.scrollY || window.pageYOffset || 0;

    window.addEventListener('wheel', preventScrollEvent, { passive: false, capture: true });
    window.addEventListener('touchmove', preventScrollEvent, { passive: false, capture: true });
    window.addEventListener('keydown', preventScrollKeys, true);
    window.addEventListener('scroll', keepScrollPosition, true);
    isScrollLocked = true;
}

function keepScrollPosition() {
    if (!isSelectionMode || scrollLocking) return;
    const currentY = window.scrollY || window.pageYOffset || 0;
    if (currentY !== savedScrollY) {
        scrollLocking = true;
        window.scrollTo(0, savedScrollY);
        scrollLocking = false;
    }
}

function unlockPageScroll() {
    if (!isScrollLocked) return;
    window.removeEventListener('wheel', preventScrollEvent, true);
    window.removeEventListener('touchmove', preventScrollEvent, true);
    window.removeEventListener('keydown', preventScrollKeys, true);
    window.removeEventListener('scroll', keepScrollPosition, true);

    window.scrollTo(0, savedScrollY);
    isScrollLocked = false;
}

// Lắng nghe message từ popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'activateSelectionMode') {
        activateSelectionMode();
        sendResponse({ status: 'Selection Mode activated' });
    }
});

/**
 * Kích hoạt Selection Mode
 */
function activateSelectionMode() {
    isSelectionMode = true;
    isSelecting = false;
    lockPageScroll();

    // Tạo overlay
    createOverlay();

    // Tạo khung chọn (rỗng lúc đầu)
    selectionBox = document.createElement('div');
    selectionBox.id = 'fc-selection-box';
    selectionBox.className = 'fc-selection-box';
    document.body.appendChild(selectionBox);

    // Đổi con trỏ thành crosshair
    document.body.style.cursor = 'crosshair';

    // Thêm event listeners vào overlay để đảm bảo single-click + drag hoạt động
    if (overlay) {
        overlay.addEventListener('mousedown', handleMouseDown);
        overlay.addEventListener('mousemove', handleMouseMove);
        overlay.addEventListener('mouseup', handleMouseUp);
    }
    document.addEventListener('keydown', handleKeyDown);

    console.log('✓ Selection Mode activated');
}

/**
 * Tạo overlay làm mờ toàn màn hình
 */
function createOverlay() {
    overlay = document.createElement('div');
    overlay.id = 'fc-overlay';
    overlay.className = 'fc-overlay';
    document.body.appendChild(overlay);
    // Giữ overlay focusable để ngăn hành vi mặc định của trang khi cần
    overlay.tabIndex = -1;
}

/**
 * Xử lý sự kiện mousedown
 */
function handleMouseDown(e) {
    if (!isSelectionMode) return;

    // Bỏ qua click trên toolbar/nút điều khiển, nhưng cho phép click trên overlay để bắt đầu kéo
    if (e.target.classList && (e.target.classList.contains('fc-toolbar') || e.target.classList.contains('fc-btn'))) {
        return;
    }

    // Ngăn sự kiện mặc định của trang (ví dụ kéo chọn text)
    try { e.preventDefault(); e.stopPropagation(); } catch (err) {}

    isSelecting = true;
    selectionStart = { x: e.clientX, y: e.clientY };
    selectionEnd = { x: e.clientX, y: e.clientY };

    // Ẩn popup cũ nếu có
    if (resultPopup && resultPopup.parentNode) {
        resultPopup.parentNode.removeChild(resultPopup);
        resultPopup = null;
    }
    removeDetectionBox();
    removeOutsideClickHandler();
}

/**
 * Xử lý sự kiện mousemove
 */
function handleMouseMove(e) {
    if (!isSelectionMode || !isSelecting) return;

    selectionEnd = { x: e.clientX, y: e.clientY };

    // Cập nhật vị trí và kích thước khung chọn
    const x = Math.min(selectionStart.x, selectionEnd.x);
    const y = Math.min(selectionStart.y, selectionEnd.y);
    const width = Math.abs(selectionEnd.x - selectionStart.x);
    const height = Math.abs(selectionEnd.y - selectionStart.y);

    selectionBox.style.left = x + 'px';
    selectionBox.style.top = y + 'px';
    selectionBox.style.width = width + 'px';
    selectionBox.style.height = height + 'px';
}

/**
 * Xử lý sự kiện mouseup
 */
function handleMouseUp() {
    if (!isSelectionMode || !isSelecting) return;

    isSelecting = false;

    // Tính toán vùng chọn bình thường
    const selection = normalizeSelection({
        x1: selectionStart.x,
        y1: selectionStart.y,
        x2: selectionEnd.x,
        y2: selectionEnd.y
    });

    // Kiểm tra vùng chọn có hợp lệ không (tối thiểu 10x10px)
    if (!isValidSelection(selection)) {
        console.log('❌ Vùng chọn quá nhỏ');
        return;
    }

    console.log('✓ Vùng chọn:', selection);
    // Hiển thị toolbar xác nhận (Confirm / Cancel)
    showToolbar(selection);
}

/**
 * Tạo toolbar Confirm/Cancel và hiển thị gần vùng chọn
 */
function showToolbar(selection) {
    removeToolbar();

    toolbarElem = document.createElement('div');
    toolbarElem.className = 'fc-toolbar';

    const btnConfirm = document.createElement('button');
    btnConfirm.className = 'fc-btn fc-btn-confirm';
    btnConfirm.textContent = 'Xác nhận';
    const btnCancel = document.createElement('button');
    btnCancel.className = 'fc-btn fc-btn-cancel';
    btnCancel.textContent = 'Hủy';

    toolbarElem.appendChild(btnConfirm);
    toolbarElem.appendChild(btnCancel);
    document.body.appendChild(toolbarElem);

    // Position toolbar centered below selection
    const toolbarWidth = 180;
    const toolbarHeight = 40;
    let x = selection.x + selection.width / 2 - toolbarWidth / 2;
    let y = selection.y + selection.height + 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (x < 8) x = 8;
    if (x + toolbarWidth > vw - 8) x = vw - toolbarWidth - 8;
    if (y + toolbarHeight > vh - 8) y = selection.y - toolbarHeight - 12;
    if (y < 8) y = 8;

    toolbarElem.style.left = x + 'px';
    toolbarElem.style.top = y + 'px';

    // Prevent clicks from propagating to underlying page
    toolbarElem.addEventListener('mousedown', (ev) => { ev.stopPropagation(); });

    btnConfirm.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        btnConfirm.disabled = true;
        btnCancel.disabled = true;
        // Capture tab and process
        chrome.runtime.sendMessage({ action: 'captureTab' }, (response) => {
            if (chrome.runtime.lastError) {
                showNotification('❌ Lỗi extension: ' + chrome.runtime.lastError.message, 'error');
                btnConfirm.disabled = false;
                btnCancel.disabled = false;
                return;
            }
            if (response && response.imageData) {
                removeToolbar();
                processSelection(response.imageData, selection);
            } else {
                showNotification('❌ Lỗi khi chụp ảnh', 'error');
                btnConfirm.disabled = false;
                btnCancel.disabled = false;
            }
        });
    });

    btnCancel.addEventListener('click', (ev) => {
        ev.stopPropagation();
        removeToolbar();
        // Clear selection box so user can reselect
        if (selectionBox) {
            selectionBox.style.width = '0px';
            selectionBox.style.height = '0px';
        }
    });
}

function removeToolbar() {
    if (toolbarElem && toolbarElem.parentNode) {
        toolbarElem.parentNode.removeChild(toolbarElem);
    }
    toolbarElem = null;
}

function removeDetectionBox() {
    if (detectionBoxElem && detectionBoxElem.parentNode) {
        detectionBoxElem.parentNode.removeChild(detectionBoxElem);
    }
    detectionBoxElem = null;
}

function removeOutsideClickHandler() {
    if (outsideClickHandler) {
        document.removeEventListener('mousedown', outsideClickHandler, true);
    }
    outsideClickHandler = null;
}

function attachOutsideClickToClose() {
    removeOutsideClickHandler();

    outsideClickHandler = (event) => {
        const target = event.target;
        const clickInsidePopup = resultPopup && resultPopup.contains(target);
        const clickInsideBox = detectionBoxElem && detectionBoxElem.contains(target);
        const clickInsideToolbar = toolbarElem && toolbarElem.contains(target);
        const clickInsideSelection = selectionBox && selectionBox.contains(target);

        if (clickInsidePopup || clickInsideBox || clickInsideToolbar || clickInsideSelection) {
            return;
        }

        deactivateSelectionMode();
    };

    // Delay một tick để tránh bắt trúng click vừa bấm nút Xác nhận
    setTimeout(() => {
        if (outsideClickHandler) {
            document.addEventListener('mousedown', outsideClickHandler, true);
        }
    }, 0);
}

/**
 * Xử lý sự kiện keydown (ESC để hủy)
 */
function handleKeyDown(e) {
    if (!isSelectionMode) return;

    if (e.key === 'Escape') {
        deactivateSelectionMode();
    }
}

/**
 * Xử lý vùng chọn: crop, gửi backend
 */
function processSelection(imageUrl, selection) {
    console.log('⏳ Đang crop ảnh...');

    cropImage(imageUrl, selection, (blob) => {
        if (!blob) {
            showNotification('❌ Lỗi crop ảnh', 'error');
            return;
        }

        console.log('✓ Ảnh đã crop, kích thước:', blob.size, 'bytes');
        console.log('⏳ Đang gửi tới backend...');

        // Gửi qua background service worker bằng dataURL (JSON-safe cho chrome.runtime.sendMessage)
        const reader = new FileReader();
        reader.onloadend = () => {
            const imageDataUrl = reader.result;

            chrome.runtime.sendMessage({ action: 'sendToBackend', imageDataUrl }, (data) => {
                if (chrome.runtime.lastError) {
                    showNotification('❌ Lỗi kết nối tới backend', 'error');
                    console.error('Runtime error:', chrome.runtime.lastError);
                    return;
                }

                if (data && data.error) {
                    showNotification('❌ Lỗi: ' + (data.error || 'Server error'), 'error');
                    console.error('Backend error:', data);
                } else if (data && data.result) {
                    displayResult(selection, data);
                } else {
                    showNotification('❌ Không nhận được phản hồi hợp lệ từ backend', 'error');
                    console.error('Invalid response:', data);
                }
            });
        };
        reader.onerror = () => {
            showNotification('❌ Lỗi xử lý ảnh trước khi gửi', 'error');
        };
        reader.readAsDataURL(blob);
    });
}

/**
 * Hiển thị kết quả bằng popup
 */
function displayResult(selection, result) {
    const foodName = result.result || 'Unknown';
    const confidence = (result.confidence * 100).toFixed(2);
    const selectedSize = `${Math.round(selection.width)} x ${Math.round(selection.height)} px`;
    const statusText = result.status || 'success';

    console.log(`✓ Kết quả: ${foodName} (${confidence}%)`);

    // Ẩn khung chọn
    if (selectionBox) {
        selectionBox.style.display = 'none';
    }

    // Khi đã có kết quả, chỉ mở tương tác click nhưng vẫn giữ khóa scroll để tránh lệch box
    if (overlay) {
        overlay.style.pointerEvents = 'none';
        overlay.style.backgroundColor = 'transparent';
    }
    document.body.style.cursor = 'auto';

    removeDetectionBox();

    // Vẽ box object theo kết quả model (tọa độ trả về theo ảnh crop nên cần chia pixelRatio)
    if (result.bbox && typeof result.bbox.x1 === 'number') {
        const ratio = window.devicePixelRatio || 1;
        const boxX = selection.x + result.bbox.x1 / ratio;
        const boxY = selection.y + result.bbox.y1 / ratio;
        const boxW = Math.max(2, (result.bbox.x2 - result.bbox.x1) / ratio);
        const boxH = Math.max(2, (result.bbox.y2 - result.bbox.y1) / ratio);

        detectionBoxElem = document.createElement('div');
        detectionBoxElem.className = 'fc-detection-box';
        detectionBoxElem.style.left = `${boxX}px`;
        detectionBoxElem.style.top = `${boxY}px`;
        detectionBoxElem.style.width = `${boxW}px`;
        detectionBoxElem.style.height = `${boxH}px`;

        const label = document.createElement('div');
        label.className = 'fc-detection-label';
        label.textContent = `${foodName} ${(result.confidence * 100).toFixed(1)}%`;
        detectionBoxElem.appendChild(label);

        document.body.appendChild(detectionBoxElem);
    }

    // Tạo popup hiển thị kết quả
    resultPopup = document.createElement('div');
    resultPopup.className = 'fc-result-popup';
    resultPopup.innerHTML = `
        <div class="fc-result-content">
            <div class="fc-result-title">Kết quả</div>
            <div class="fc-result-food">${foodName}</div>
            <div class="fc-result-confidence">
                Độ tin cậy: ${confidence}%
            </div>
            <div class="fc-result-meta">Trạng thái: ${statusText}</div>
            <div class="fc-result-meta">Vùng chọn: ${selectedSize}</div>
            ${result.bbox ? `<div class="fc-result-meta">BBox: (${Math.round(result.bbox.x1)}, ${Math.round(result.bbox.y1)}) - (${Math.round(result.bbox.x2)}, ${Math.round(result.bbox.y2)})</div>` : ''}
            <div class="fc-result-hint">Bấm ra ngoài để đóng</div>
        </div>
    `;

    // Tính toán vị trí popup gần vùng chọn
    // Đặt popup ở góc trên bên phải để không che vùng chọn
    const x = Math.max(12, window.innerWidth - 340);
    const y = 16;

    resultPopup.style.left = x + 'px';
    resultPopup.style.top = y + 'px';

    document.body.appendChild(resultPopup);
    attachOutsideClickToClose();
}

/**
 * Hiển thị thông báo tạm thời
 */
function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `fc-notification fc-notification-${type}`;
    notification.textContent = message;
    document.body.appendChild(notification);

    setTimeout(() => {
        notification.remove();
    }, 3000);
}

/**
 * Thoát Selection Mode
 */
function deactivateSelectionMode() {
    isSelectionMode = false;
    isSelecting = false;

    // Xóa event listeners
    if (overlay) {
        overlay.removeEventListener('mousedown', handleMouseDown);
        overlay.removeEventListener('mousemove', handleMouseMove);
        overlay.removeEventListener('mouseup', handleMouseUp);
    }
    document.removeEventListener('keydown', handleKeyDown);

    // Xóa các phần tử
    if (selectionBox && selectionBox.parentNode) {
        selectionBox.remove();
        selectionBox = null;
    }
    if (overlay && overlay.parentNode) {
        overlay.remove();
        overlay = null;
    }
    if (resultPopup && resultPopup.parentNode) {
        resultPopup.remove();
        resultPopup = null;
    }
    removeToolbar();
    removeDetectionBox();
    removeOutsideClickHandler();
    unlockPageScroll();

    // Khôi phục con trỏ chuột
    document.body.style.cursor = 'auto';

    console.log('✓ Selection Mode deactivated');
}
