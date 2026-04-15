from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
import asyncio
import os
import uuid
import logging
from datetime import datetime
from app.services.yolo_service import yolo_service
from app.services import storage_service
from app.services import geocode_service
from app.middleware.auth import validate_csrf, get_current_user, verify_jwt_token
from app.supabase_client import supabase_admin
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

    - For 'user' role: result is automatically saved as a pending report
      so admins can review it. Returns a report_id in the response.
    - For 'reporter' / 'admin' role: pure detection only — reporters use
      /reports/submit to persist their own reports with full metadata.
    """
    # Authenticate — all roles allowed
    user = await verify_jwt_token(request, credentials)
    role = user.get("role", "user")
    user_id = user["id"]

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

    # ── Auto-persist report for 'user' role only ──────────────────────────────
    report_id = None
    if role == "user" and supabase_admin:
        try:
            # Try to get lat/lng from request headers (sent by frontend)
            lat_header = request.headers.get("X-User-Latitude")
            lng_header = request.headers.get("X-User-Longitude")
            latitude = float(lat_header) if lat_header else 0.0
            longitude = float(lng_header) if lng_header else 0.0

            # Reverse-geocode if we have real coords
            address = None
            if latitude != 0.0 and longitude != 0.0:
                try:
                    address = await geocode_service.reverse_geocode(latitude, longitude)
                except Exception:
                    address = f"Lat {latitude:.4f}, Lng {longitude:.4f}"

            # Determine severity from detection count + confidence
            severity = _infer_severity(total_objects, avg_confidence)

            # Estimate waste from detections
            estimated_waste_kg = _estimate_waste_kg(detections) if detections else None

            report_data = {
                "reporter_id": user_id,
                "image_url": image_url,
                "latitude": latitude,
                "longitude": longitude,
                "address": address,
                "description": f"Auto-submitted via AI Detect tool. {total_objects} object(s) detected.",
                "severity": severity,
                "status": "pending",
                "source_type": "user_detect",
                "estimated_waste_kg": estimated_waste_kg,
            }

            res = supabase_admin.table("reports").insert(report_data).execute()
            if res.data:
                report_id = res.data[0]["id"]

                # Save detections — bbox columns are corners (x1,y1,x2,y2)
                if detections:
                    det_rows = [
                        {
                            "report_id": report_id,
                            "class_name": d["class_name"],
                            "confidence": round(d["confidence"], 6),
                            # Convert center+size to corners
                            "bbox_x1": round(d.get("bbox_x", 0) - d.get("bbox_w", 0) / 2, 6),
                            "bbox_y1": round(d.get("bbox_y", 0) - d.get("bbox_h", 0) / 2, 6),
                            "bbox_x2": round(d.get("bbox_x", 0) + d.get("bbox_w", 0) / 2, 6),
                            "bbox_y2": round(d.get("bbox_y", 0) + d.get("bbox_h", 0) / 2, 6),
                        }
                        for d in detections
                    ]
                    supabase_admin.table("detections").insert(det_rows).execute()

                # Create map pin
                supabase_admin.table("map_pins").insert({
                    "report_id": report_id,
                    "latitude": latitude,
                    "longitude": longitude,
                    "severity": severity,
                    "primary_class": primary_class,
                    "thumbnail_url": image_url,
                    "total_objects": total_objects,
                }).execute()

        except Exception as e:
            logger.error(f"Failed to auto-save user detection report: {e}")
            # Non-fatal — detection result still returns to the user


    return {
        "status": "success",
        "file_id": file_id,
        "image_url": image_url,
        "storage": "s3" if storage_service.is_s3_url(image_url) else "local",
        "report_id": report_id,       # non-null for user role
        "pending_review": role == "user" and report_id is not None,
        "summary": {
            "total_objects": total_objects,
            "primary_class": primary_class,
            "avg_confidence": round(avg_confidence, 4),
        },
        "detections": detections,
    }


def _infer_severity(total_objects: int, avg_confidence: float) -> str:
    """Derive a severity level from detection count and confidence."""
    if total_objects == 0:
        return "low"
    if total_objects >= 10 or avg_confidence >= 0.85:
        return "high"
    if total_objects >= 5 or avg_confidence >= 0.65:
        return "medium"
    return "low"


# Average kg per detected object by class
_WASTE_KG_PER_OBJECT: dict = {
    "plastic_bottle": 0.025,
    "plastic_bag":    0.008,
    "glass_bottle":   0.35,
    "can":            0.015,
    "cardboard":      0.20,
    "paper":          0.05,
    "styrofoam":      0.03,
    "tyre":           4.5,
    "battery":        0.20,
    "e_waste":        0.50,
    "general_waste":  0.15,  # fallback
}


def _estimate_waste_kg(detections: list) -> float:
    """Estimate total waste in kg from a list of YOLO detection dicts."""
    total = 0.0
    for d in detections:
        cls = d.get("class_name", "").lower()
        total += _WASTE_KG_PER_OBJECT.get(cls, _WASTE_KG_PER_OBJECT["general_waste"])
    return round(total, 3)


def _remove(path: str) -> None:
    try:
        if os.path.exists(path):
            os.remove(path)
    except OSError:
        pass
