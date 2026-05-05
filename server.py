"""
server.py - FastAPI Backend cho Food Classifier Extension
Sử dụng model YOLO từ best.pt để phân loại các món ăn từ ảnh
"""

from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from ultralytics import YOLO
from PIL import Image
import io
import uvicorn
import logging
from typing import Dict, Any, Optional
import os
from contextlib import asynccontextmanager

# ===== Cấu hình logging =====
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ===== Load Model =====
def _load_user_model_only() -> Optional[YOLO]:
    logger.info("📦 Đang load model từ best.pt bằng Ultralytics mặc định...")

    if not os.path.exists('best.pt'):
        logger.error("❌ Không tìm thấy file best.pt")
        return None

    try:
        model_obj = YOLO('best.pt')
        logger.info("✅ Model loaded successfully via YOLO('best.pt')")
        return model_obj
    except Exception as e_load:
        logger.error(f"❌ YOLO('best.pt') failed: {e_load}")
        return None


try:
    model = _load_user_model_only()
except Exception as e:
    logger.error(f"❌ Lỗi khi load model: {e}")
    model = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("=" * 50)
    logger.info("🍜 Food Classifier API Server Starting...")
    logger.info("=" * 50)

    if model:
        logger.info(f"✅ Model loaded with {len(model.names)} classes")
        logger.info(f"📊 Classes: {list(model.names.values())}")
    else:
        logger.info("⚠️  Model chưa load được từ best.pt")

    yield

    logger.info("=" * 50)
    logger.info("👋 Food Classifier API Server Shutting Down...")
    logger.info("=" * 50)


# ===== Khởi tạo FastAPI app =====
app = FastAPI(
    title="Food Classifier API",
    description="API phân loại/nhận diện các món ăn",
    version="1.0.0",
    lifespan=lifespan,
)

# ===== CORS Middleware - Cho phép request từ extension =====
# Extension chạy từ chrome:// scheme, nên cần CORS cho phép all origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Cho phép tất cả origins (extension)
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ===== Health Check Endpoint =====
@app.get("/health")
async def health():
    """
    Endpoint kiểm tra server có sẵn sàng không
    """
    return {
        "status": "healthy",
        "service": "Food Classifier API",
        "model_loaded": model is not None
    }


# ===== Main Prediction Endpoint =====
@app.post("/predict")
async def predict(file: UploadFile = File(...)) -> Dict[str, Any]:
    """
    Endpoint nhận ảnh và trả kết quả phân loại/nhận diện
    
    Input:
    - file: Ảnh (upload formdata)
    
    Output:
    - result: Tên của object/class được phát hiện
    - confidence: Độ tin cậy (0.0 - 1.0)
    """
    
    try:
        if model is None:
            raise HTTPException(status_code=503, detail="Model chưa load được từ best.pt")

        if not file.filename:
            raise HTTPException(status_code=400, detail="Không có file")
        
        logger.info(f"📥 Nhận file: {file.filename}")
        
        # Đọc file ảnh
        image_data = await file.read()
        image = Image.open(io.BytesIO(image_data))
        
        # Chuyển ảnh sang RGB (nếu cần)
        if image.mode != 'RGB':
            image = image.convert('RGB')
        
        logger.info(f"📸 Ảnh kích thước: {image.size}")
        
        # Chạy YOLO inference
        logger.info("🔬 Đang chạy model inference...")
        results = model.predict(image, conf=0.3)  # conf=0.3 để mở rộng detection
        
        # Xử lý kết quả
        if results and len(results) > 0:
            result = results[0]
            
            # Nếu có detection
            if result.boxes is not None and len(result.boxes) > 0:
                # Lấy box có confidence cao nhất
                boxes = result.boxes
                best_idx = boxes.conf.argmax()
                best_box = boxes[best_idx]
                
                # Lấy class name
                class_id = int(best_box.cls)
                class_name = result.names[class_id]
                confidence = float(best_box.conf)
                xyxy = best_box.xyxy[0].tolist()
                bbox = {
                    "x1": float(xyxy[0]),
                    "y1": float(xyxy[1]),
                    "x2": float(xyxy[2]),
                    "y2": float(xyxy[3])
                }
                
                logger.info(f"✅ Phát hiện: {class_name} (confidence: {confidence:.2f})")
                
                return {
                    "result": class_name,
                    "confidence": confidence,
                    "bbox": bbox,
                    "status": "success"
                }
            else:
                # Không phát hiện gì
                logger.warning("⚠️  Không phát hiện object nào")
                return {
                    "result": "Unknown",
                    "confidence": 0.0,
                    "status": "no_detection"
                }
        else:
            logger.warning("⚠️  Model không trả kết quả")
            return {
                "result": "Error",
                "confidence": 0.0,
                "status": "error"
            }
            
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Lỗi: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Server error: {str(e)}")


# ===== OPTIONS for CORS Preflight =====
@app.options("/predict")
async def options_predict():
    """
    Xử lý CORS preflight requests
    """
    return {
        "status": "ok"
    }


# ===== Root Endpoint =====
@app.get("/")
async def root():
    """
    Root endpoint - thông tin về API
    """
    return {
        "message": "🍜 Food Classifier API Server",
        "version": "1.0.0",
        "endpoints": {
            "health": "GET /health",
            "predict": "POST /predict",
            "docs": "GET /docs"
        },
        "model_status": "Loaded" if model else "Not loaded"
    }


# ===== Debug: Test endpoint =====
@app.get("/info")
async def info():
    """
    Endpoint thông tin về model
    """
    if not model:
        return {"model": "Not loaded"}
    
    try:
        return {
            "model": "YOLO (best.pt)",
            "task": "detection",
            "classes": len(model.names),
            "class_names": model.names,
            "model_loaded": True
        }
    except Exception:
        return {"model": "Error getting info"}


# ===== Main - Chạy server =====
if __name__ == "__main__":
    """
    Chạy server bằng Uvicorn
    
    Cách chạy:
    - python server.py
    
    Server sẽ lắng nghe tại: http://localhost:8000
    Docs (Swagger): http://localhost:8000/docs
    ReDoc: http://localhost:8000/redoc
    """
    
    print("""
    ╔════════════════════════════════════════╗
    ║  🍜 Food Classifier API Server        ║
    ║  Version: 1.0.0                        ║
    ╚════════════════════════════════════════╝
    
    📍 URL: http://localhost:8000
    📚 Docs: http://localhost:8000/docs
    """)
    
    # Chạy server
    uvicorn.run(
        app,
        host="127.0.0.1",
        port=8000,
        reload=False,  # Không auto-reload để tiết kiệm RAM
        log_level="info"
    )
