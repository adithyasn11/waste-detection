from fastapi import APIRouter, UploadFile, File, HTTPException
import shutil
import os
import uuid
from app.services.yolo_service import yolo_service

router = APIRouter(prefix="/detect", tags=["Detection"])

UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

@router.post("/")
async def detect_image(file: UploadFile = File(...)):
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image type")

    file_id = str(uuid.uuid4())
    ext_split = file.filename.split(".")
    extension = ext_split[-1] if len(ext_split) > 1 else "jpg"
    
    file_path = f"{UPLOAD_FOLDER}/{file_id}.{extension}"

    try:
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(status_code=500, detail="Failed to save image locally")

    # Run AI inference
    try:
        detections = yolo_service.detect(file_path)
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

    return {
        "status": "success",
        "file_id": file_id,
        "image_url": f"/uploads/{file_id}.{extension}",
        "summary": {
            "total_objects": total_objects,
            "primary_class": primary_class,
            "avg_confidence": round(avg_confidence, 4)
        },
        "detections": detections
    }
