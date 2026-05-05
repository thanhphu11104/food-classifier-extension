# 🍜 Food Classifier Chrome Extension

Một Chrome Extension Manifest V3 cho phép phân loại các món ăn bằng cách kéo chuột chọn vùng hình ảnh trên trang web.

## 📋 Yêu cầu hệ thống

- Chrome/Chromium v88+
- Python 3.8+
- FastAPI
- UV​ICORN
- YOLOv8 (thông qua Ultralytics)

## 📁 Cấu trúc thư mục

```
Mon_an/
├── manifest.json          # Manifest V3 của extension
├── popup.html            # Giao diện popup
├── popup.js              # Logic popup
├── background.js         # Service Worker (chụp ảnh)
├── content.js            # Content Script (vẽ khung chọn)
├── utils.js              # Hàm hỗ trợ (crop ảnh)
├── style.css             # Stylesheet giao diện
├── best.pt               # Model YOLOv8 pre-trained
├── server.py             # FastAPI backend
└── README.md             # File này
```

## 🚀 Hướng dẫn cài đặt & chạy

### Bước 1: Cài đặt Extension Chrome

1. Mở Chrome rồi vào `chrome://extensions/`
2. Bật "Developer mode" ở góc trên bên phải
3. Click "Load unpacked"
4. Chọn thư mục hiện tại của extension
5. Extension "Food Classifier" sẽ xuất hiện trong danh sách

### Bước 2: Chuẩn bị Backend (Python)

#### 2.1. Tạo môi trường ảo (Virtual Environment)

```bash
# Trên Windows
python -m venv venv
venv\Scripts\activate

# Trên macOS/Linux
python3 -m venv venv
source venv/bin/activate
```

#### 2.2. Cài đặt thư viện cần thiết

```bash
pip install fastapi uvicorn python-multipart ultralytics pillow
```

**Lưu ý** nếu cài YOLOv8 lâu, bạn có thể đợi hoặc dùng:
```bash
pip install --no-cache-dir ultralytics
```

### Bước 3: Chạy Backend Server

```bash
python server.py
```

Nếu thành công, bạn sẽ thấy:
```
INFO:     Uvicorn running on http://127.0.0.1:8000
```

**Lưu ý quan trọng**: Server phải đang chạy trước khi sử dụng extension!

### Bước 4: Sử dụng Extension

1. Vào bất kỳ trang web nào
2. Click icon "Food Classifier" trên thanh công cụ Chrome
3. Popup sẽ hiển thị "Bấm nút để kích hoạt chế độ chọn"
4. Bấm nút "Bắt đầu chọn"
5. Con trỏ chuột sẽ đổi thành crosshair (✕)
6. **Kéo chuột** để chọn vùng chứa hình món ăn
7. Thả chuột → Extension sẽ:
   - Chụp toàn bộ tab hiện tại
   - Crop vùng bạn chọn
   - Gửi tới backend để phân loại
   - Hiển thị tên món ăn + độ tin cậy
8. Sau 3 giây, popup sẽ tự động đóng

### Bước 5: Thoát Selection Mode

- **Nhấn ESC** để hủy Selection Mode bất kỳ lúc nào
- Hoặc nhấn nút Back nếu cần

## 🔧 Cấu hình Backend

File `server.py` chứa FastAPI server đơn giản:
- Endpoint: `POST http://localhost:8000/predict`
- Input: File ảnh (multipart/form-data)
- Output: JSON `{ "result": "tên_món_ăn", "confidence": 0.95 }`

### Yêu cầu Input

```
POST /predict
Content-Type: multipart/form-data

file: <ảnh.png>
```

### Output mẫu

```json
{
  "result": "Bánh mì",
  "confidence": 0.96
}
```

## 🎨 Giao diện & Feature

- **Overlay mờ**: Toàn màn hình được làm mờ khi ở Selection Mode
- **Khung chọn**: Hiển thị đường viền cam/orange khi kéo chuột
- **Popup kết quả**: Hiển thị tên món ăn + độ tin cậy
- **Notification**: Thông báo lỗi hoặc thành công tạm thời
- **Responsive**: Hoạt động trên mọi website (kể cả những site có CSS phức tạp)

## 📊 Mô tả từng File

### manifest.json
- Định nghĩa metadata extension
- Khai báo permissions (activeTab, scripting, tabs)
- Chỉ định background service worker
- Khai báo content scripts

### popup.html / popup.js
- Giao diện nút "Bắt đầu chọn"
- Gửi message kích hoạt Selection Mode tới content script

### background.js (Service Worker)
- Lắng nghe message từ content script
- **Chụp ảnh tab** bằng `chrome.tabs.captureVisibleTab()`
- **Gửi ảnh tới backend** `http://localhost:8000/predict`

### content.js
- **Vẽ khung chọn** khi kéo chuột
- **Tạo overlay** làm mờ màn hình
- **Xử lý event**: mousedown, mousemove, mouseup, keydown (ESC)
- **Hiển thị popup kết quả** sau khi nhận phản hồi

### utils.js
- `cropImage()`: Crop ảnh từ screenshot bằng Canvas
- `isValidSelection()`: Kiểm tra vùng chọn hợp lệ
- `normalizeSelection()`: Tính toán tọa độ bình thường

### style.css
- CSS cho overlay, khung chọn, popup, notification
- Animations: slideIn (notification), popupAppear (popup)
- Màu sắc: Cam (#FF6B35) cho khung chọn

### server.py
- FastAPI server chạy tại `localhost:8000`
- Endpoint `/predict` xử lý ảnh bằng YOLOv8
- CORS enabled để cho phép request từ extension

## 🐛 Troubleshooting

### 1. "Không thể kích hoạt chế độ chọn" - Lỗi 16

**Nguyên nhân**: Content script chưa được inject vào trang hiện tại
**Cách giải quyết**:
- Thử reload trang (F5)
- Hoặc cài lại extension (xóa rồi load lại)

### 2. "Không nhận được phản hồi từ backend"

**Nguyên nhân**: Backend chưa chạy hoặc không đúng port
**Cách giải quyết**:
- Chạy `python server.py`
- Kiểm tra server chạy tại `http://localhost:8000`
- Đảm bảo không có firewall chặn port 8000

### 3. Popup không hiển thị kết quả

**Nguyên nhân**: 
- Ảnh quá mờ hoặc không chứa hình ăn
- Model không nhận diện được
**Cách giải quyết**:
- Chọn vùng rõ ràng hơn
- Kiểm tra logmô rường backend xem kết quả gì

### 4. Extension không hoạt động với một số website

**Nguyên nhân**: Website sử dụng iframe hoặc Shadow DOM
**Cách giải quyết**:
- Hiện tại extension hoạt động với hầu hết website
- Nếu cần, có thể thêm `run_at: document_start` trong manifest

## 💡 Tips & Tricks

1. **Chọn vùng chính xác**: Chọn vùng nhỏ với hình ảnh để tăng độ chính xác
2. **Nếu chậm**: Có thể là backend đang load model → chờ 1-2 giây
3. **Debug**: Mở DevTools (F12) → Console để xem log chi tiết
4. **Model YOLOv8**: File `best.pt` phải có sẵn để server hoạt động

## 📝 License

MIT License - Tự do sử dụng và chỉnh sửa

## 👨‍💻 Phát triển thêm

Các ý tưởng mở rộng:
- [ ] Cho phép upload ảnh trực tiếp
- [ ] Hiển thị các màn hình khác nhau ngoài food (bounding boxes)
- [ ] Lưu lịch sử phân loại
- [ ] Tùy chỉnh server backend URL trong extension options
- [ ] Hỗ trợ nhiều model khác nhau
- [ ] Phát hiện & phân loại multiple objects

---

**Tác giả**: Food Classifier Dev Team  
**Version**: 1.0.0  
**Updated**: 2024
