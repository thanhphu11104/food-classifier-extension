/**
 * popup.js - Xử lý sự kiện click nút "Bắt đầu chọn" trong popup
 */

function isRestrictedUrl(url) {
    if (!url) return true;
    return (
        url.startsWith('chrome://') ||
        url.startsWith('edge://') ||
        url.startsWith('about:') ||
        url.startsWith('devtools://') ||
        url.startsWith('chrome-extension://') ||
        url.startsWith('view-source:')
    );
}

async function activateSelectionOnTab(tabId) {
    return chrome.tabs.sendMessage(tabId, { action: 'activateSelectionMode' });
}

async function injectContentScripts(tabId) {
    await chrome.scripting.insertCSS({
        target: { tabId },
        files: ['style.css']
    });

    await chrome.scripting.executeScript({
        target: { tabId },
        files: ['utils.js', 'content.js']
    });
}

document.getElementById('startBtn').addEventListener('click', async () => {
    try {
        // Lấy tab hiện tại
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const currentTab = tabs[0];

        if (!currentTab || !currentTab.id) {
            alert('Không thể lấy tab hiện tại');
            return;
        }

        if (isRestrictedUrl(currentTab.url)) {
            alert('Trang hiện tại không hỗ trợ Selection Mode. Hãy mở một trang web thường (http/https) rồi thử lại.');
            return;
        }

        try {
            // Thử kích hoạt trực tiếp trước
            await activateSelectionOnTab(currentTab.id);
        } catch (error) {
            const message = (error && error.message) ? error.message : '';
            const missingReceiver = message.includes('Receiving end does not exist') || message.includes('Could not establish connection');

            if (!missingReceiver) {
                throw error;
            }

            // Tab chưa có content script (ví dụ tab mở trước khi reload extension) -> inject rồi thử lại
            await injectContentScripts(currentTab.id);
            await activateSelectionOnTab(currentTab.id);
        }

        // Đóng popup
        window.close();
    } catch (error) {
        console.error('Lỗi:', error);
        alert('Lỗi khi kích hoạt chế độ chọn. Hãy reload tab và thử lại.');
    }
});
