from fastapi import APIRouter, UploadFile, File, HTTPException, Depends, Form
from typing import Optional
import os
import uuid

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
    max_frames: int = Form(default=20),
    interval_sec: float = Form(default=1.0),
    user=Depends(require_role("reporter", "admin")),
):
    """
    Accept a video upload (drone/camera footage), extract frames at intervals,
    run YOLOv8m on each frame, and return aggregated detection results.
    Reporter + Admin only.
    """
    if not file.content_type or file.content_type not in ALLOWED_VIDEO_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid video type. Allowed: MP4, MPEG, MOV, AVI, WEBM, MKV",
        )

    # Read entire file into memory once, check size
    contents = await file.read()
    if len(contents) > MAX_VIDEO_SIZE:
        raise HTTPException(status_code=413, detail="Video too large. Maximum size is 100 MB.")

    # Save video locally
    file_id = str(uuid.uuid4())
    ext_split = (file.filename or "video.mp4").split(".")
    extension = ext_split[-1].lower() if len(ext_split) > 1 else "mp4"
    video_path = os.path.join(UPLOAD_FOLDER, f"{file_id}.{extension}")

    try:
        with open(video_path, "wb") as buffer:
            buffer.write(contents)
    except Exception:
        raise HTTPException(status_code=500, detail="Failed to save video")

    # Get video metadata
    metadata = get_video_metadata(video_path)

    # Extract frames
    try:
        frame_paths = extract_frames(
            video_path,
            max_frames=min(max_frames, 30),
            interval_sec=max(interval_sec, 0.5),
        )
    except Exception as e:
        _cleanup(video_path, [])
        raise HTTPException(status_code=500, detail=f"Frame extraction failed: {str(e)}")

    if not frame_paths:
        _cleanup(video_path, [])
        raise HTTPException(status_code=400, detail="Could not extract any frames from this video")

    # Run YOLO on each frame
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

    # Upload a representative thumbnail (first frame with detections, or first frame)
    thumbnail_url = f"/uploads/{os.path.basename(frame_paths[0])}"
    thumbnail_frame = frame_paths[0]
    for fr, fp in zip(frame_results, frame_paths):
        if fr["total_objects"] > 0:
            thumbnail_frame = fp
            thumbnail_url = f"/uploads/{os.path.basename(fp)}"
            break

    try:
        remote_path = f"videos/{file_id}_thumb.jpg"
        public_url = storage_service.upload_image(thumbnail_frame, remote_path)
        if public_url:
            thumbnail_url = public_url
    except Exception:
        pass

    # Upload the video itself
    video_url = f"/uploads/{file_id}.{extension}"
    try:
        remote_video_path = f"videos/{file_id}.{extension}"
        public_video_url = storage_service.upload_image(video_path, remote_video_path)
        if public_video_url:
            video_url = public_video_url
    except Exception:
        pass

    # Aggregate summary
    total_objects = len(all_detections)
    if all_detections:
        classes = [d["class_name"] for d in all_detections]
        primary_class = max(set(classes), key=classes.count)
        avg_confidence = sum(d["confidence"] for d in all_detections) / total_objects
    else:
        primary_class = None
        avg_confidence = 0.0

    # Deduplicate detections across frames (keep highest confidence per class)
    unique_by_class: dict[str, dict] = {}
    for d in all_detections:
        cls = d["class_name"]
        if cls not in unique_by_class or d["confidence"] > unique_by_class[cls]["confidence"]:
            unique_by_class[cls] = d

    # Class counts across all frames
    class_counts: dict[str, int] = {}
    for d in all_detections:
        cls = d["class_name"]
        class_counts[cls] = class_counts.get(cls, 0) + 1

    # Frames with detections
    frames_with_waste = sum(1 for fr in frame_results if fr["total_objects"] > 0)

    # Cleanup extracted frames (keep thumbnail)
    for fp in frame_paths:
        if fp != thumbnail_frame:
            try:
                os.remove(fp)
            except Exception:
                pass

    return {
        "status": "success",
        "file_id": file_id,
        "video_url": video_url,
        "thumbnail_url": thumbnail_url,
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


def _cleanup(video_path: str, frame_paths: list[str]):
    """Best-effort removal of temp files."""
    for p in [video_path, *frame_paths]:
        try:
            if os.path.exists(p):
                os.remove(p)
        except Exception:
            pass
