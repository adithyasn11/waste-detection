from fastapi import APIRouter, UploadFile, File, HTTPException, Depends, Form
import os
import uuid
from datetime import datetime

from app.services.yolo_service import yolo_service
from app.services.video_service import extract_frames, get_video_metadata
from app.services import storage_service
from app.middleware.auth import require_role, validate_csrf

router = APIRouter(prefix="/detect/video", tags=["Video Detection"])

UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

MAX_VIDEO_SIZE = 100 * 1024 * 1024  # 100 MB
ALLOWED_VIDEO_TYPES = {
    "video/mp4", "video/mpeg", "video/quicktime", "video/x-msvideo",
    "video/webm", "video/x-matroska",
}


@router.post("", dependencies=[Depends(validate_csrf)])
@router.post("/", dependencies=[Depends(validate_csrf)], include_in_schema=False)
async def detect_video(
    file: UploadFile = File(...),
    max_frames: int = Form(default=6),
    interval_sec: float = Form(default=2.0),
    user=Depends(require_role("reporter", "admin")),
):
    """
    Accept a video upload, extract frames at intervals, run YOLOv8m on each frame,
    upload video + representative thumbnail to S3, and return aggregated detections.
    Reporter + Admin only.
    """
    if not file.content_type or file.content_type not in ALLOWED_VIDEO_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Invalid video type. Allowed: MP4, MPEG, MOV, AVI, WEBM, MKV",
        )

    contents = await file.read()
    if len(contents) > MAX_VIDEO_SIZE:
        raise HTTPException(status_code=413, detail="Video too large. Maximum size is 100 MB.")

    file_id = str(uuid.uuid4())
    year = datetime.utcnow().strftime("%Y")
    ext_split = (file.filename or "video.mp4").split(".")
    extension = ext_split[-1].lower() if len(ext_split) > 1 else "mp4"
    video_path = os.path.join(UPLOAD_FOLDER, f"{file_id}.{extension}")

    try:
        with open(video_path, "wb") as f:
            f.write(contents)
    except Exception:
        raise HTTPException(status_code=500, detail="Failed to save video")

    metadata = get_video_metadata(video_path)

    # ── Extract frames ────────────────────────────────────────────────────────
    try:
        frame_paths = extract_frames(
            video_path,
            max_frames=min(max_frames, 8),  # hard cap at 8 frames to keep inference under 60s
            interval_sec=max(interval_sec, 1.0),
        )
    except Exception as e:
        _cleanup_all([video_path])
        raise HTTPException(status_code=500, detail=f"Frame extraction failed: {str(e)}")

    if not frame_paths:
        _cleanup_all([video_path])
        raise HTTPException(status_code=400, detail="Could not extract any frames from this video")

    # ── Run YOLO on each frame ────────────────────────────────────────────────
    frame_results = []
    all_detections = []

    for i, fpath in enumerate(frame_paths):
        try:
            detections = yolo_service.detect(fpath)
        except Exception:
            detections = []
        frame_results.append({
            "frame_index": i,
            "detections": detections,
            "total_objects": len(detections),
        })
        all_detections.extend(detections)

    # Pick best thumbnail: first frame with detections, else frame 0
    thumbnail_frame = frame_paths[0]
    for fr, fp in zip(frame_results, frame_paths):
        if fr["total_objects"] > 0:
            thumbnail_frame = fp
            break

    # ── Upload thumbnail to S3 ────────────────────────────────────────────────
    thumb_basename = os.path.basename(thumbnail_frame)
    thumbnail_url = f"/uploads/{thumb_basename}"  # local fallback

    if storage_service.is_configured():
        try:
            thumb_key = f"videos/{year}/{file_id}_thumb.jpg"
            thumbnail_url = storage_service.upload_file(thumbnail_frame, thumb_key)
        except Exception as e:
            import logging
            logging.getLogger(__name__).warning(f"S3 thumbnail upload failed: {e}")

    # ── Upload video to S3 ────────────────────────────────────────────────────
    video_url = f"/uploads/{file_id}.{extension}"  # local fallback

    if storage_service.is_configured():
        try:
            video_key = f"videos/{year}/{file_id}.{extension}"
            video_url = storage_service.upload_file(
                video_path,
                video_key,
                content_type=file.content_type,
            )
        except Exception as e:
            import logging
            logging.getLogger(__name__).warning(f"S3 video upload failed: {e}")

    # ── Clean up all local files ──────────────────────────────────────────────
    # Remove video if uploaded to S3
    if storage_service.is_s3_url(video_url):
        _cleanup_all([video_path])
    # Remove all frames (only the thumbnail may still be needed locally)
    for fp in frame_paths:
        if storage_service.is_s3_url(thumbnail_url) or fp != thumbnail_frame:
            _cleanup_all([fp])

    # ── Aggregate summary ─────────────────────────────────────────────────────
    total_objects = len(all_detections)
    if all_detections:
        classes = [d["class_name"] for d in all_detections]
        primary_class = max(set(classes), key=classes.count)
        avg_confidence = sum(d["confidence"] for d in all_detections) / total_objects
    else:
        primary_class = None
        avg_confidence = 0.0

    unique_by_class: dict[str, dict] = {}
    for d in all_detections:
        cls = d["class_name"]
        if cls not in unique_by_class or d["confidence"] > unique_by_class[cls]["confidence"]:
            unique_by_class[cls] = d

    class_counts: dict[str, int] = {}
    for d in all_detections:
        cls = d["class_name"]
        class_counts[cls] = class_counts.get(cls, 0) + 1

    frames_with_waste = sum(1 for fr in frame_results if fr["total_objects"] > 0)

    return {
        "status": "success",
        "file_id": file_id,
        "video_url": video_url,
        "thumbnail_url": thumbnail_url,
        "storage": "s3" if storage_service.is_s3_url(video_url) else "local",
        "video_metadata": metadata,
        "analysis": {
            "frames_analyzed": len(frame_results),
            "frames_with_waste": frames_with_waste,
            "total_objects_across_frames": total_objects,
            "primary_class": primary_class,
            "avg_confidence": round(avg_confidence, 4) if avg_confidence else 0,
            "class_counts": class_counts,
        },
        "frame_results": frame_results,
        "detections": list(unique_by_class.values()),
    }


def _cleanup_all(paths: list[str]) -> None:
    """Best-effort removal of a list of local files."""
    for p in paths:
        try:
            if p and os.path.exists(p):
                os.remove(p)
        except OSError:
            pass
