# 🔧 TROUBLESHOOTING - Khắc Phục Sự Cố

Hướng dẫn chi tiết khắc phục các lỗi thường gặp.

---

## ❌ Lỗi 1: "Không thể kích hoạt chế độ chọn"

### Triệu chứng
- Bấm nút "Bắt đầu chọn" không có gì xảy ra
- Hoặc có lỗi trong console

### Nguyên nhân thường gặp

**1. Content Script chưa inject vào trang**
- Trang load trước khi extension cài
- Cache browser chưa clear

**Cách khắc phục:**
1. Reload trang hiện tại (F5 hoặc Ctrl+R)
2. Nếu vẫn không được: Cài lại extension
   - `chrome://extensions/` → delete Food Classifier
   - Load unpacked lại

**2. Extension chưa được cấp quyền cho trang này**
- Trang này không trong `<all_urls>`

**Cách khắc phục:**
- Check manifest.json có `"<all_urls>"` chưa
- Hoặc test trên trang khác (Google, GitHub, v.v.)

**3. Trang web dùng Shadow DOM hoặc iframe**
- Một số site hiện đại dùng Shadow DOM
- Content script không inject vào Shadow DOM mặc định

**Cách khắc phục:**
- Test trên trang khác trước
- Nếu cần, thêm `run_at: "document_start"` trong manifest

---

## ❌ Lỗi 2: "Không nhận được phản hồi từ backend"

### Triệu chứng
- Kéo chuột chọn vùng OK
- Nhưng popup không hiển thị kết quả
- Console có error: "Cannot connect to localhost:8000"

### Nguyên nhân thường gặp

**1. Backend server không chạy**
- Python server chưa start

**Cách khắc phục:**
```bash
# Mở terminal mới (hoặc tab mới)
cd /path/to/Mon_an
source venv/bin/activate  # hoặc venv\Scripts\activate
python server.py
```

Phải thấy:
```
INFO:     Uvicorn running on http://127.0.0.1:8000
```

**2. Port 8000 đã bị chiếm dụng**
- Một ứng dụng khác dùng port 8000

**Cách kiểm tra (Windows):**
```powershell
netstat -ano | findstr :8000
```

**Cách kiểm tra (macOS/Linux):**
```bash
lsof -i :8000
```

**Cách khắc phục:**
- Kill process cũ
- Hoặc đổi port trong `server.py`:
  ```python
  uvicorn.run(..., port=8001)  # Đổi từ 8000 → 8001
  ```
  Và cập nhật `background.js`:
  ```javascript
  fetch('http://localhost:8001/predict', ...)
  ```

**3. Firewall chặn port 8000**
- Windows Firewall hoặc antivirus chặn

**Cách khắc phục:**
- Windows Defender → Firewall → Allow app through firewall
- Hoặc dùng port khác (xem trên)

**4. CORS issues**
- Browser chặn request từ extension

**Cách kiểm tra:**
- Mở DevTools (F12)
- Network tab
- Thấy request tới `http://localhost:8000/predict` có status BLOCKED?

**Cách khắc phục:**
- `server.py` phải có:
  ```python
  app.add_middleware(
      CORSMiddleware,
      allow_origins=["*"]
  )
  ```

---

## ❌ Lỗi 3: "ModuleNotFoundError: No module named 'fastapi'"

### Triệu chứ
- Chạy `python server.py`
- Thấy lỗi: `ModuleNotFoundError`

### Nguyên nhân
- Packages chưa install

### Cách khắc phục
```bash
# Chắc chắn đã activate virtual environment
source venv/bin/activate  # macOS/Linux
# hoặc
venv\Scripts\activate     # Windows

# Install thư viện
pip install -r requirements.txt

# Hoặc install manual:
pip install fastapi uvicorn python-multipart ultralytics pillow
```

---

## ❌ Lỗi 4: "best.pt not found"

### Triệu chứng
- Server start nhưng khi predict: `FileNotFoundError: best.pt`

### Nguyên nhân
- File `best.pt` chưa có trong thư mục project

### Cách khắc phục

**Tùy chọn 1: Đã có file best.pt**
- Copy file vào thư mục `Mon_an/`
- Confirm sử dụng:
  ```bash
  ls best.pt  # macOS/Linux
  dir best.pt # Windows
  ```

**Tùy chọn 2: Tải model từ Ultralytics**
- Sửa `server.py`:
  ```python
  # Thay từ:
  model = YOLO('best.pt')
  
  # Thành:
  model = YOLO('yolov8n.pt')  # nano model
  # hoặc
  model = YOLO('yolov8s.pt')  # small model
  ```
  
**Tùy chọn 3: Train model riêng**
- Nếu muốn model detect đồ ăn cụ thể
- Cần dataset + environment
- Vượt phạm vi guide này

---

## ❌ Lỗi 5: "Chrome says 'Error loading unpacked extension'"

### Triệu chứn
- Khi load unpacked: `Error loading the unpacked extension`

### Nguyên nhân thường gặp

**1. manifest.json invalid**
- Syntax error (missing comma, quote, v.v.)
- File manifest.json bị corrupt

**Cách khắc phục:**
```bash
# Kiểm tra syntax JSON
# Dùng online tool: https://jsonlint.com/
# Paste manifest.json content vào → validate
```

**2. File bị missing**
- Thiếu file cần (background.js, content.js, v.v.)

**Cách khắc phục:**
- Đảm bảo có tất cả file:
  ```
  ✓ manifest.json
  ✓ popup.html
  ✓ popup.js
  ✓ background.js
  ✓ content.js
  ✓ utils.js
  ✓ style.css
  ```

**3. Windows: File path issue**
- Dùng backslash `\` thay vì `/`

**Cách khắc phục:**
- Chrome hiểu cả 2 loại
- Nếu không được, thử:
  - Delete extension
  - Reload unpacked lại

---

## ❌ Lỗi 6: "Extension không hoạt động trên một số website"

### Triệu chứn
- Hoạt động tốt trên Google Images
- Nhưng không hoạt động trên site khác (VD: Instagram, Twitter)

### Nguyên nhân

**1. Site cấm extension**
- Một số site (Facebook, Amazon, v.v.) cấm third-party script

**Cách khắc phục:**
- Không thể bypass được - là security feature của site

**2. Page dùng Shadow DOM**
- Content script không see được phần tử trong Shadow DOM

**Cách khắc phục:**
- Test website khác
- Nếu cần: Phức tạp hơn, cần edit manifest (ngoài scope này)

**3. Site có strict CSP (Content Security Policy)**
- Site block inline scripts và external resources

**Cách khắc phục:**
- Đó là bảo mật - không nên bypass
- Test trên site khác

---

## ❌ Lỗi 7: "Popup không hiển thị kết quả, nhưng console không có error"

### Triệu chứn
- Extension run, kéo chuột OK
- Nhưng popup kết quả không appear
- Console không thấy error rõ ràng

### Nguyên nhân thường gặp

**1. Backend trả kết quả "Unknown"**
- Model không detect được object

**Cách kiểm tra:**
- Cấp popup vẫn hiển thị nhưng nó nó render "Unknown"
- Backend log: Kiểm tra server stdout
  ```
  [INFO] Phát hiện: Unknown (confidence: 0.0)
  ```

**Cách khắc phục:**
- Chọn vùng rõ ràng hơn
- Đảm bảo là hình ăn (nếu model là food classifier)
- Kiểm tra model: `http://localhost:8000/info` → xem class names

**2. Popup render nhưng position sai (render outside viewport)**
- Popup hiển thị ngoài màn hình

**Cách khắc phục:**
- Thêm boundary check trong `displayResult()`:
  ```javascript
  let x = selection.x + selection.width / 2 - 75;
  let y = selection.y + selection.height + 10;
  
  // Ensure popup không vượt khỏi viewport
  if (x < 0) x = 10;
  if (y + 100 > window.innerHeight) y = selection.y - 100;
  ```

**3. Timeout quá ngắn (auto-close trước khi nhìn thấy)**
- Popup hiện 3 giây rồi đóng
- Bạn không kịp nhìn?

**Cách khắc phục:**
- Sửa `content.js`:
  ```javascript
  setTimeout(() => deactivateSelectionMode(), 5000);  // 5 giây thay vì 3
  ```

---

## ❌ Lỗi 8: "Ảnh upload nhưng model trả error"

### Triệu chứn
- Extension gửi ảnh thành công
- Frontend thấy: `"status": "error"`
- Hoặc statuscode 500 từ backend

### Cách debug

**Bước 1: Kiểm tra log backend**
```
Terminal chạy server.py → xem output
```

**Bước 2: Test backend trực tiếp**
```bash
curl -X POST -F "file=@test_image.png" http://localhost:8000/predict
```

Nếu có error, sẽ thấy ngay

**Bước 3: Kiểm tra file best.pt**
```bash
ls -lh best.pt
file best.pt
```

Phải thấy:
```
best.pt: data (PyTorch model / 114MB)
```

**Bước 4: Kiểm tra YOLOv8 install**
```bash
python -c "from ultralytics import YOLO; print('OK')"
```

---

## ❌ Lỗi 9: "Server chậm / timeout"

### Triệu chứn
- Extension kéo chọn OK
- Nhưng chờ mãi không respond
- Hoặc timeout error

### Nguyên nhân

**1. Model chậm (đặc biệt lần đầu)**
- YOLOv8 model nặng
- GPU không available
- CPU yếu

**Triệu chứ bình thường:**
- Lần đầu: 5-10 giây (load model)
- Lần sau: 1-2 giây (model in memory)

**Cách khắc phục:**
- Đợi là bình thường
- Hoặc dùng model nhỏ hơn:
  ```python
  model = YOLO('yolov8n.pt')  # nano - nhanh
  ```

**2. Ảnh quá to**
- Ảnh full page > 5MB

**Cách khắc phục:**
- Thêm resize logic trong `server.py`:
  ```python
  img = Image.open(...)
  # Giảm size nếu quá lớn
  if img.size[0] > 1920:
      img.thumbnail((1920, 1080))
  ```

**3. Browser / Extension crash trước khi respond**
  
**Cách khắc phục:**
- Kiểm tra Chrome memory usage
- Hoặc test trên trang khác

---

## ✅ Verification Checklist

Trước khi report bug, kiểm tra:

- [ ] Python version ≥ 3.8: `python --version`
- [ ] Virtual env active: `pip list | grep fastapi`
- [ ] Server chạy: `curl http://localhost:8000/health`
- [ ] best.pt có sẵn: `ls best.pt`
- [ ] Extension load: `chrome://extensions/` thấy Food Classifier
- [ ] Content script inject: DevTools Console không error
- [ ] Test trên trang khác: (VD: Google Images)

---

## 🆘 Nếu vẫn không được

### Tìm thông tin debug

**1. Chrome DevTools Console**
```
Right-click page → Inspect → Console tab
```
Ghi lại toàn bộ error message

**2. Backend log**
Terminal chạy server → Copy output

**3. Browser Network log**
```
DevTools → Network tab
Request tới http://localhost:8000/predict
Xem Headers và Response
```

### Report issue
Nếu submit issue, cung cấp:
1. Python version
2. Chrome version
3. Full error message từ console
4. Backend server log output
5. Bước bạn làm trước khi lỗi xuất hiện

---

**Phần troubleshooting hoàn tất!** 🔧

Hy vọng giúp bạn giải quyết được vấn đề!
