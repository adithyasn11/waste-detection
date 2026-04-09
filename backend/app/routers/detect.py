from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
import shutil
import os
import uuid
from app.services.yolo_service import yolo_service
from app.services import storage_service
from app.middleware.auth import validate_csrf, get_current_user

router = APIRouter(prefix="/detect", tags=["Detection"])

UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

MAX_FILE_SIZE = 20 * 1024 * 1024  # 20 MB


@router.post("", dependencies=[Depends(validate_csrf)])
@router.post("/", dependencies=[Depends(validate_csrf)], include_in_schema=False)
async def detect_image(file: UploadFile = File(...), user=Depends(get_current_user)):
    """
    Accept a multipart/form-data image upload, run YOLOv8m inference,
    upload the image to Supabase Storage (waste-media bucket), and return
    JSON with bounding boxes, confidence scores, and a public media URL.
    Requires authentication.
    """
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image type")

    # Check file size before writing to disk
    contents = await file.read()
    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="File too large. Maximum size is 10 MB.")

    file_id = str(uuid.uuid4())
    ext_split = (file.filename or "image.jpg").split(".")
    extension = ext_split[-1].lower() if len(ext_split) > 1 else "jpg"

    local_path = f"{UPLOAD_FOLDER}/{file_id}.{extension}"

    # Save the already-read contents to disk for inference
    try:
        with open(local_path, "wb") as buffer:
            buffer.write(contents)
    except Exception:
        raise HTTPException(status_code=500, detail="Failed to save image locally")

    # Run AI inference
    try:
        detections = yolo_service.detect(local_path)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Inference failed: {str(e)}")

    total_objects = len(detections)

    if detections:
        classes = [d["class_name"] for d in detections]
        primary_class = max(set(classes), key=classes.count)
        avg_confidence = sum(d["confidence"] for d in detections) / total_objects
    else:
        primary_class = None
        avg_confidence = 0.0

    # Upload to Supabase Storage (non-blocking fallback to local URL)
    image_url = f"/uploads/{file_id}.{extension}"
    try:
        remote_path = f"images/{file_id}.{extension}"
        public_url = storage_service.upload_image(local_path, remote_path)
        if public_url:
            image_url = public_url
    except Exception:
        # Fall back to local static URL — storage not configured or failed
        pass

    # Clean up local file after successful upload to remote storage
    if image_url != f"/uploads/{file_id}.{extension}":
        try:
            os.remove(local_path)
        except OSError:
            pass

    return {
        "status": "success",
        "file_id": file_id,
        "image_url": image_url,
        "summary": {
            "total_objects": total_objects,
            "primary_class": primary_class,
            "avg_confidence": round(avg_confidence, 4),
        },
        "detections": detections,
    }
