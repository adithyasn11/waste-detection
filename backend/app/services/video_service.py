"""
video_service.py — Extract frames from uploaded videos for YOLO analysis.
"""
import os
import uuid
import cv2
import logging

logger = logging.getLogger(__name__)

UPLOAD_FOLDER = "uploads"


def extract_frames(video_path: str, max_frames: int = 20, interval_sec: float = 1.0) -> list[str]:
    """
    Extract frames from a video file at a fixed interval.

    Args:
        video_path:   Path to the local video file.
        max_frames:   Maximum number of frames to extract.
        interval_sec: Seconds between extracted frames.

    Returns:
        List of file paths to the extracted frame images.
    """
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise RuntimeError("Could not open video file")

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    duration_sec = total_frames / fps if fps > 0 else 0

    frame_interval = int(fps * interval_sec)
    if frame_interval < 1:
        frame_interval = 1

    frame_paths: list[str] = []
    frame_idx = 0
    extracted = 0

    while extracted < max_frames:
        cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
        ret, frame = cap.read()
        if not ret:
            break

        frame_id = f"vframe_{uuid.uuid4().hex[:12]}"
        frame_path = os.path.join(UPLOAD_FOLDER, f"{frame_id}.jpg")
        cv2.imwrite(frame_path, frame)
        frame_paths.append(frame_path)

        extracted += 1
        frame_idx += frame_interval

    cap.release()

    logger.info(
        f"Extracted {len(frame_paths)} frames from video "
        f"(duration={duration_sec:.1f}s, fps={fps:.1f})"
    )
    return frame_paths


def get_video_metadata(video_path: str) -> dict:
    """Return basic video metadata: duration, fps, resolution."""
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        return {}

    fps = cap.get(cv2.CAP_PROP_FPS) or 0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    duration = total_frames / fps if fps > 0 else 0

    cap.release()
    return {
        "duration_sec": round(duration, 2),
        "fps": round(fps, 2),
        "width": width,
        "height": height,
        "total_frames": total_frames,
    }
