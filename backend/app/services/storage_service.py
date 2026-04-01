"""
storage_service.py — Supabase Storage integration.

Uploads images/videos to the waste-media bucket and returns public URLs.
"""
import os
import mimetypes
from app.supabase_client import supabase

BUCKET = "waste-media"


def upload_image(local_path: str, remote_path: str) -> str:
    """
    Upload a local file to Supabase Storage.

    Args:
        local_path:  Local filesystem path to the file.
        remote_path: Destination path inside the bucket, e.g. "images/uuid.jpg".

    Returns:
        Public URL string for the uploaded file.

    Raises:
        RuntimeError: if Supabase is not configured or upload fails.
    """
    if not supabase:
        raise RuntimeError("Supabase client not configured — check .env")

    mime_type, _ = mimetypes.guess_type(local_path)
    mime_type = mime_type or "application/octet-stream"

    with open(local_path, "rb") as f:
        data = f.read()

    try:
        supabase.storage.from_(BUCKET).upload(
            path=remote_path,
            file=data,
            file_options={"content-type": mime_type, "upsert": "true"},
        )
    except Exception as e:
        raise RuntimeError(f"Storage upload failed: {str(e)}")

    # Build public URL
    url_resp = supabase.storage.from_(BUCKET).get_public_url(remote_path)
    return url_resp


def delete_file(remote_path: str) -> None:
    """Delete a file from Supabase Storage (best-effort, no error raised)."""
    if not supabase:
        return
    try:
        supabase.storage.from_(BUCKET).remove([remote_path])
    except Exception:
        pass
