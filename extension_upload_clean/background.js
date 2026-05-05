/**
 * background.js - Service Worker cho Chrome Extension
 * Nhiệm vụ: Xử lý chụp ảnh tab (screenshotting) và giao tiếp với content.js
 */

// Lắng nghe message từ content.js
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'captureTab') {
        // Chụp ảnh tab hiện tại
        captureCurrentTab((imageData) => {
            sendResponse({ imageData });
        });
        return true; // Cho biết rằng chúng ta sẽ gửi phản hồi sau
    }

    if (message.action === 'sendToBackend') {
        // Gửi ảnh tới backend
        sendImageToBackend(message.imageDataUrl, (result) => {
            sendResponse(result);
        });
        return true;
    }
});

/**
 * Chụp ảnh tab hiện tại
 * @param {Function} callback - Hàm callback để trả kết quả
 */
function captureCurrentTab(callback) {
    chrome.tabs.captureVisibleTab(null, { format: 'png' }, (screenshotUrl) => {
        if (chrome.runtime.lastError) {
            console.error('Lỗi khi chụp ảnh:', chrome.runtime.lastError);
            callback(null);
        } else {
            callback(screenshotUrl);
        }
    });
}

/**
 * Gửi ảnh tới backend (localhost:8000/predict)
 * @param {string} imageDataUrl - Ảnh ở dạng data URL
 * @param {Function} callback - Hàm callback
 */
async function sendImageToBackend(imageDataUrl, callback) {
    if (!imageDataUrl || typeof imageDataUrl !== 'string') {
        callback({ error: 'Missing image data' });
        return;
    }

    const formData = new FormData();
    try {
        const imageResponse = await fetch(imageDataUrl);
        const blob = await imageResponse.blob();
        formData.append('file', blob, 'image.png');

        const response = await fetch('http://localhost:8000/predict', {
            method: 'POST',
            body: formData
        });

        let data = null;
        try {
            data = await response.json();
        } catch (e) {
            callback({ error: 'Backend trả về dữ liệu không phải JSON' });
            return;
        }

        if (!response.ok) {
            const detail = data && (data.detail || data.error) ? (data.detail || data.error) : `HTTP ${response.status}`;
            callback({ error: detail });
            return;
        }

        callback(data);
    } catch (error) {
        console.error('Lỗi khi gửi tới backend:', error);
        callback({ error: error.message || 'Failed to fetch backend' });
    }
}
