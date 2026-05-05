# 🏗️ ARCHITECTURE - Kiến trúc Extension & Backend

Tài liệu chi tiết về cách hoạt động của Food Classifier Extension.

---

## 📊 Kiến Trúc Tổng Thể

```
┌─────────────────────────────────────────────────────────────┐
│                     CHROME BROWSER                          │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌──────────────── EXTENSION ────────────────┐             │
│  │                                           │             │
│  │  popup.html / popup.js                    │             │
│  │    ↓ (click "Bắt đầu")                   │             │
│  │                                           │             │
│  │  chrome.runtime.sendMessage()             │             │
│  │    ↓                                      │             │
│  │  content.js (inject vào trang web)        │             │
│  │    ├─ Vẽ khung chọn (selection box)      │             │
│  │    ├─ Tạo overlay (làm mờ)               │             │
│  │    ├─ Listen mouse events                │             │
│  │    └─ Hiển thị kết quả (popup)           │             │
│  │                                           │             │
│  │  background.js (Service Worker)           │             │
│  │    ├─ chrome.tabs.captureVisibleTab()    │             │
│  │    └─ HTTP POST → Backend                │             │
│  └──────────────────────────────────────────┘             │
│                                                             │
│  ┌─────────────── WEB PAGE ──────────────┐                │
│  │  (trang web bất kỳ)                    │                │
│  │  Gọi content.js events                 │                │
│  └────────────────────────────────────────┘                │
│                                                             │
└─────────────────────────────────────────────────────────────┘
                        ↓ HTTP POST
┌──────────────────────────────────────────┐
│        BACKEND (localhost:8000)          │
├──────────────────────────────────────────┤
│  FastAPI + Uvicorn                      │
│           ↓                              │
│  YOLOv8 Model (best.pt)                 │
│           ↓                              │
│  { "result": "....", confidence: 0.95 } │
└──────────────────────────────────────────┘
```

---

## 🔄 Luồng hoạt động Chi tiết

### 1. Người dùng Kích Hoạt Extension

```
User click icon Food Classifier
         ↓
popup.html hiển thị
         ↓
popup.js click "Bắt đầu chọn"
         ↓
chrome.runtime.sendMessage({ action: 'activateSelectionMode' })
```

### 2. Content Script Kích Hoạt Selection Mode

```javascript
// File: content.js

chrome.runtime.onMessage.addListener((message) => {
    if (message.action === 'activateSelectionMode') {
        activateSelectionMode();  // ← Bắt đầu chế độ
    }
});

function activateSelectionMode() {
    // 1. Tạo overlay làm mờ
    createOverlay();
    
    // 2. Tạo khung chọn (rỗng)
    selectionBox = document.createElement('div');
    document.body.appendChild(selectionBox);
    
    // 3. Thay đổi cursor → crosshair
    document.body.style.cursor = 'crosshair';
    
    // 4. Listen mouse events
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('keydown', handleKeyDown);
}
```

### 3. Người dùng Kéo Chuột Chọn Vùng

```
mousedown (bắt đầu kéo)
    ↓ selectionStart = {x, y}
mousemove (kéo)
    ↓ cập nhật selectionBox.width, height
    ↓ hiển thị khung chọn real-time
mouseup (thả)
    ↓ tính toán vùng chọn cuối cùng
    ↓ normalizeSelection() → {x, y, width, height}
```

### 4. Gửi Message để Chụp Ảnh

```javascript
// File: content.js → background.js

chrome.runtime.sendMessage(
    { action: 'captureTab' },
    (response) => {
        const imageUrl = response.imageData;  // screenshot URL
        processSelection(imageUrl, selection);
    }
);
```

### 5. Background Service Worker Chụp Ảnh

```javascript
// File: background.js

function captureCurrentTab(tabId, callback) {
    chrome.tabs.captureVisibleTab(null, { format: 'png' }, (screenshotUrl) => {
        callback(screenshotUrl);
        // screenshotUrl là data URL kiểu: data:image/png;base64,...
    });
}
```

### 6. Crop Ảnh bằng Canvas

```javascript
// File: utils.js

function cropImage(imageUrl, selection, callback) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();
    
    img.onload = () => {
        // Tính vùng crop có tính đến pixel ratio
        const pixelRatio = window.devicePixelRatio || 1;
        const cropX = selection.x * pixelRatio;
        const cropY = selection.y * pixelRatio;
        // ...
        
        // Vẽ vùng crop lên canvas
        ctx.drawImage(img, cropX, cropY, ...);
        
        // Convert canvas → Blob
        canvas.toBlob(callback, 'image/png');
    };
    
    img.src = imageUrl;  // data URL
}
```

### 7. Gửi Ảnh tới Backend

```javascript
// File: background.js

function sendImageToBackend(blob, callback) {
    const formData = new FormData();
    formData.append('file', blob, 'image.png');
    
    fetch('http://localhost:8000/predict', {
        method: 'POST',
        body: formData
    })
    .then(response => response.json())
    .then(data => callback(data));
}
```

**HTTP Request:**
```
POST /predict HTTP/1.1
Host: localhost:8000
Content-Type: multipart/form-data; boundary=...

--boundary
Content-Disposition: form-data; name="file"; filename="image.png"
Content-Type: image/png

[binary image data]
--boundary--
```

### 8. Backend Xử Lý & Trả Kết Quả

```python
# File: server.py

@app.post("/predict")
async def predict(file: UploadFile):
    image = Image.open(io.BytesIO(await file.read()))
    results = model.predict(image)
    
    # Lấy detection có confidence cao nhất
    best_box = results[0].boxes[best_idx]
    class_name = results[0].names[class_id]
    confidence = float(best_box.conf)
    
    return {
        "result": class_name,
        "confidence": confidence
    }
```

**HTTP Response:**
```json
{
  "result": "Bánh mì",
  "confidence": 0.96
}
```

### 9. Hiển Thị Kết Quả trên Trang Web

```javascript
// File: content.js

function displayResult(selection, result) {
    resultPopup = document.createElement('div');
    resultPopup.className = 'fc-result-popup';
    resultPopup.innerHTML = `
        <div>${result.result}</div>
        <div>Độ tin cậy: ${result.confidence * 100}%</div>
    `;
    
    // Đặt popup gần vùng chọn
    resultPopup.style.left = (selection.x + selection.width / 2 - 75) + 'px';
    resultPopup.style.top = (selection.y + selection.height + 10) + 'px';
    
    document.body.appendChild(resultPopup);
    
    // Tự động thoát sau 3 giây
    setTimeout(() => deactivateSelectionMode(), 3000);
}
```

### 10. Thoát Selection Mode

```javascript
function deactivateSelectionMode() {
    isSelectionMode = false;
    
    // Xóa event listeners
    document.removeEventListener('mousedown', handleMouseDown);
    // ...
    
    // Xóa elements
    selectionBox.remove();
    overlay.remove();
    resultPopup.remove();
    
    // Khôi phục cursor
    document.body.style.cursor = 'auto';
}
```

---

## 📁 Chi Tiết Từng File

### manifest.json
```json
{
  "manifest_version": 3,           // MV3 (bắt buộc)
  "permissions": ["activeTab", "scripting", "tabs"],
  "host_permissions": ["<all_urls>"],  // Cho phép trên tất cả sites
  "background": {
    "service_worker": "background.js"  // Service Worker (không dùng web worker cũ)
  },
  "content_scripts": [{
    "matches": ["<all_urls>"],
    "js": ["utils.js", "content.js"],  // Load vào tất cả trang
    "css": ["style.css"]
  }]
}
```

### popup.html / popup.js
- **Mục đích**: Giao diện nút bấm
- **Kích thước**: 300x150px
- **Khi click**: Gửi message tới content.js

### background.js (Service Worker)
- **Mục đích**: Chụp ảnh tab + gửi backend
- **Tại sao cần?**: 
  - Content script không thể gọi `chrome.tabs.captureVisibleTab()`
  - Service worker có quyền truy cập các API cao cấp
  
**Lưu ý về Service Worker MV3**:
- Không có "persistent" background
- Tự động sleep khi không dùng
- Đó là lý do dùng message-based communication

### content.js
- **Mục đích**: Vẽ giao diện trên trang web
- **Chạy ở đâu**: Directly trong page context (nhưng isolated scope)
- **Có thể làm**: DOM manipulation, event listening
- **Không thể làm**: Cross-domain fetch (nhưng XMLHttpRequest ok)

### utils.js
- **Mục đích**: Helper functions
- **Hàm chính**:
  - `cropImage()`: Dùng Canvas 2D để crop
  - `isValidSelection()`: Kiểm tra size tối thiểu
  - `normalizeSelection()`: Fix thứ tự tọa độ

### style.css
- **Elements**:
  - `.fc-overlay`: Background mờ
  - `.fc-selection-box`: Khung chọn đỏ cam
  - `.fc-result-popup`: Popup kết quả
  - `.fc-notification`: Notification tạm thời

---

## 🔐 Security & Permissions

### manifest.json Permissions

```json
{
  "permissions": [
    "activeTab",      // Truy cập tab hiện tại
    "scripting",      // Inject content script
    "tabs"            // Truy cập tab metadata
  ],
  "host_permissions": [
    "<all_urls>"      // Cho phép trên tất cả websites
  ]
}
```

**Lý do cần:**
- `activeTab`: Chụp ảnh tab hiện tại
- `scripting`: Inject content.js + utils.js
- `<all_urls>`: Hoạt động trên bất kỳ website nào

### Content Security Policy

Extension này không cần CSP đặc biệt vì:
- Không fetch từ inline scripts
- Không dùng `eval()`
- Tất cả code đều từ local files

### CORS & Backend

Backend cần CORS vì extension gửi request từ:
```
Origin: chrome-extension://[extension-id]
```

Chrome ko cho phép nếu backend không reply với:
```
Access-Control-Allow-Origin: *
```

Vì vậy server.py có:
```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"]
)
```

---

## 🚀 Performance Optimization

### 1. Image Compression
- Screenshot là PNG (có thể lớn ~ 100-500KB)
- Crop giảm kích thước xuống ~ 20-100KB
- Backend có thể giảm thêm bằng PIL

### 2. Lazy Loading Model
- Server load model khi khởi động
- Lần đầu có thể slow (2-3 giây)
- Recommendation: Xài Lite models cho speed

### 3. Service Worker Lifecycle
- MV3 Service Worker sleep sau 5 phút không dùng
- First request có thể slow do wake-up
- Đó là bình thường

---

## 🧪 Testing & Debugging

### Extension DevTools
```
F12 → Console → để xem log từ content script
```

### Service Worker Debug
```
chrome://extensions/ → Food Classifier → "Service worker" link
```

### Backend Debug
```bash
curl -X POST -F "file=@test.png" http://localhost:8000/predict
```

### Browser Console Log
```javascript
// Tất cả debug message bắt đầu với:
// ✓ (success)
// ❌ (error)
// ⏳ (loading)
// 📸 (image)
```

---

## 🔄 Message Flow Communication

### popup.js → content.js
```
Action: 'activateSelectionMode'
```

### content.js → background.js
```
Action: 'captureTab'
Response: { imageData: 'data:image/png;...' }
```

```
Action: 'sendToBackend'
Params: { blob: Blob }
Response: { result: 'name', confidence: 0.95 }
```

---

**Phần kiến trúc hoàn tất!** 🏗️

Bây giờ bạn hiểu cách hoạt động của toàn bộ extension.
