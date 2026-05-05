/**
 * utils.js - Các hàm công cụ hỗ trợ (crop ảnh, xử lý blob, v.v.)
 */

/**
 * Crop ảnh từ screenshot dựa trên vùng được chọn
 * @param {string} imageUrl - URL ảnh screenshot ban đầu
 * @param {Object} selection - Vùng chọn {x, y, width, height}
 * @param {Function} callback - Hàm callback nhận Blob
 */
function cropImage(imageUrl, selection, callback) {
    // Tạo canvas
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    // Tạo Image object từ URL
    const img = new Image();
    img.onload = () => {
        // Tính toán vùng crop với pixel ratio (để đảm bảo độ phân giải đúng)
        const pixelRatio = window.devicePixelRatio || 1;
        const cropX = selection.x * pixelRatio;
        const cropY = selection.y * pixelRatio;
        const cropWidth = selection.width * pixelRatio;
        const cropHeight = selection.height * pixelRatio;

        // Đảm bảo vùng crop không vượt quá ranh giới ảnh
        const finalCropX = Math.max(0, Math.min(cropX, img.width - cropWidth));
        const finalCropY = Math.max(0, Math.min(cropY, img.height - cropHeight));
        const finalCropWidth = Math.min(cropWidth, img.width - finalCropX);
        const finalCropHeight = Math.min(cropHeight, img.height - finalCropY);

        // Thiết lập kích thước canvas
        canvas.width = finalCropWidth;
        canvas.height = finalCropHeight;

        // Vẽ phần crop của ảnh lên canvas
        ctx.drawImage(
            img,
            finalCropX, finalCropY, finalCropWidth, finalCropHeight,
            0, 0, finalCropWidth, finalCropHeight
        );

        // Chuyển canvas thành Blob
        canvas.toBlob(callback, 'image/png');
    };
    
    img.onerror = () => {
        console.error('Lỗi khi load ảnh');
        callback(null);
    };

    img.src = imageUrl;
}

/**
 * Kiểm tra xem vùng chọn có hợp lệ không
 * @param {Object} selection - Vùng chọn {x, y, width, height}
 * @returns {boolean}
 */
function isValidSelection(selection) {
    return selection && 
           selection.width > 5 && 
           selection.height > 5;
}

/**
 * Tính toán tọa độ bình thường (để vùng chọn không bị âm)
 * @param {Object} rect - Hình chữ nhật {x1, y1, x2, y2}
 * @returns {Object} - Tọa độ bình thường {x, y, width, height}
 */
function normalizeSelection(rect) {
    const minX = Math.min(rect.x1, rect.x2);
    const minY = Math.min(rect.y1, rect.y2);
    const maxX = Math.max(rect.x1, rect.x2);
    const maxY = Math.max(rect.y1, rect.y2);

    return {
        x: minX,
        y: minY,
        width: maxX - minX,
        height: maxY - minY
    };
}

