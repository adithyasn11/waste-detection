from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
import asyncio
import os
import uuid
import logging
from datetime import datetime
from app.services.yolo_service import yolo_service
from app.services import storage_service
from app.middleware.auth import validate_csrf, verify_jwt_token
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi import Security, Request
from typing import Optional

router = APIRouter(prefix="/detect", tags=["Detection"])
_security = HTTPBearer(auto_error=False)

logger = logging.getLogger(__name__)

UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

MAX_FILE_SIZE = 20 * 1024 * 1024  # 20 MB


@router.post("", dependencies=[Depends(validate_csrf)])
@router.post("/", dependencies=[Depends(validate_csrf)], include_in_schema=False)
async def detect_image(
    request: Request,
    file: UploadFile = File(...),
    credentials: Optional[HTTPAuthorizationCredentials] = Security(_security),
):
    """
    Run YOLOv8m on an uploaded image and return detections.
    Pure inference — no auto-save. Callers use /reports/submit or
    /reports/user-submit to persist the report with full metadata.
    """
    # Authenticate — all roles allowed
    await verify_jwt_token(request, credentials)

    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image type")

    contents = await file.read()
    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="File too large. Maximum size is 20 MB.")

    file_id = str(uuid.uuid4())
    ext_split = (file.filename or "image.jpg").split(".")
    extension = ext_split[-1].lower() if len(ext_split) > 1 else "jpg"
    local_path = os.path.join(UPLOAD_FOLDER, f"{file_id}.{extension}")

    try:
        with open(local_path, "wb") as f:
            f.write(contents)
    except Exception:
        raise HTTPException(status_code=500, detail="Failed to save image for processing")

    # ── Run AI inference ──────────────────────────────────────────────────────
    # yolo_service.detect() is a blocking CPU call (~2-3s). Run it in a thread
    # pool so it doesn't stall the uvicorn event loop and drop the proxy connection.
    try:
        loop = asyncio.get_event_loop()
        detections = await loop.run_in_executor(None, yolo_service.detect, local_path)
    except Exception as e:
        _remove(local_path)
        raise HTTPException(status_code=500, detail=f"Inference failed: {str(e)}")

    total_objects = len(detections)
    if detections:
        classes = [d["class_name"] for d in detections]
        primary_class = max(set(classes), key=classes.count)
        avg_confidence = sum(d["confidence"] for d in detections) / total_objects
    else:
        primary_class = None
        avg_confidence = 0.0

    # ── Upload to S3 ──────────────────────────────────────────────────────────
    year = datetime.utcnow().strftime("%Y")
    s3_key = f"images/{year}/{file_id}.{extension}"
    image_url = f"/uploads/{file_id}.{extension}"  # local fallback

    if storage_service.is_configured():
        try:
            image_url = storage_service.upload_file(local_path, s3_key)
            _remove(local_path)
        except Exception as e:
            logger.warning(f"S3 upload failed, keeping local file: {e}")
    # If S3 not configured, file stays and /uploads/ proxy serves it

    return {
        "status": "success",
        "file_id": file_id,
        "image_url": image_url,
        "storage": "s3" if storage_service.is_s3_url(image_url) else "local",
        "summary": {
            "total_objects": total_objects,
            "primary_class": primary_class,
            "avg_confidence": round(avg_confidence, 4),
        },
        "detections": detections,
    }



def _remove(path: str) -> None:
    try:
        if os.path.exists(path):
            os.remove(path)
    except OSError:
        pass
