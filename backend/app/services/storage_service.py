"""
storage_service.py — AWS S3 storage integration.

All user and reporter-uploaded assets (detection images, video thumbnails,
video files, profile avatars) are stored in a single S3 bucket under
organised prefixes:

  images/    — AI-detected waste photos from /detect
  videos/    — reporter video uploads
  avatars/   — user profile pictures
  frames/    — temporary video frame extracts (TTL managed by S3 lifecycle)

Public read access is granted via a bucket policy so URLs are permanent
plain HTTPS links — no expiry, no signing needed for reads.

Environment variables required (set in backend/.env):
  AWS_ACCESS_KEY_ID
  AWS_SECRET_ACCESS_KEY
  AWS_S3_BUCKET_NAME
  AWS_S3_REGION          (e.g. ap-south-1)
"""

import os
import mimetypes
import logging
from functools import lru_cache
from typing import Optional

import boto3
from botocore.exceptions import ClientError, NoCredentialsError

logger = logging.getLogger(__name__)


# ── Config ────────────────────────────────────────────────────────────────────

def _get_cfg() -> dict:
    return {
        "access_key": os.getenv("AWS_ACCESS_KEY_ID", ""),
        "secret_key": os.getenv("AWS_SECRET_ACCESS_KEY", ""),
        "bucket":     os.getenv("AWS_S3_BUCKET_NAME", ""),
        "region":     os.getenv("AWS_S3_REGION", "us-east-1"),
    }


@lru_cache(maxsize=1)
def _is_configured() -> bool:
    cfg = _get_cfg()
    return bool(cfg["access_key"] and cfg["secret_key"] and cfg["bucket"])


def _client():
    cfg = _get_cfg()
    return boto3.client(
        "s3",
        region_name=cfg["region"],
        aws_access_key_id=cfg["access_key"],
        aws_secret_access_key=cfg["secret_key"],
    )


def _public_url(key: str) -> str:
    cfg = _get_cfg()
    region = cfg["region"]
    bucket = cfg["bucket"]
    # Virtual-hosted style URL (works for all regions)
    if region == "us-east-1":
        return f"https://{bucket}.s3.amazonaws.com/{key}"
    return f"https://{bucket}.s3.{region}.amazonaws.com/{key}"


# ── Public API ────────────────────────────────────────────────────────────────

def upload_file(
    local_path: str,
    s3_key: str,
    content_type: Optional[str] = None,
    public: bool = True,
) -> str:
    """
    Upload a local file to S3 and return its permanent public URL.

    Args:
        local_path:   Absolute or relative path to the file on disk.
        s3_key:       Destination key inside the bucket, e.g. "images/abc.jpg".
        content_type: MIME type override. Guessed from extension if None.
        public:       If True, sets ACL to public-read (requires bucket to
                      allow public ACLs, or use bucket policy instead).

    Returns:
        Public HTTPS URL string.

    Raises:
        RuntimeError: if AWS is not configured or the upload fails.
    """
    if not _is_configured():
        raise RuntimeError(
            "AWS S3 not configured. Set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, "
            "AWS_S3_BUCKET_NAME, AWS_S3_REGION in backend/.env"
        )

    if not content_type:
        content_type, _ = mimetypes.guess_type(local_path)
        content_type = content_type or "application/octet-stream"

    cfg = _get_cfg()
    client = _client()

    extra_args: dict = {"ContentType": content_type}
    # Use bucket policy for public access rather than per-object ACL
    # (ACL approach requires "Block Public Access" to be OFF for ACLs)
    # We default to not setting ACL — rely on bucket policy instead.

    try:
        client.upload_file(
            Filename=local_path,
            Bucket=cfg["bucket"],
            Key=s3_key,
            ExtraArgs=extra_args,
        )
    except NoCredentialsError:
        raise RuntimeError("AWS credentials not found or invalid.")
    except ClientError as e:
        code = e.response["Error"]["Code"]
        raise RuntimeError(f"S3 upload failed [{code}]: {e.response['Error']['Message']}")

    url = _public_url(s3_key)
    logger.info(f"S3 upload OK: {s3_key} → {url}")
    return url


# Keep old name for backwards compatibility with existing callers
def upload_image(local_path: str, remote_path: str) -> str:
    """Alias for upload_file — maintains backward compatibility."""
    return upload_file(local_path, remote_path)


def delete_file(s3_key: str) -> None:
    """
    Delete a file from S3. Best-effort — never raises.
    Accepts either a full S3 key or a full S3 URL (extracts key automatically).
    """
    if not _is_configured():
        return
    try:
        cfg = _get_cfg()
        # If caller passed a full URL, strip to key
        if s3_key.startswith("https://"):
            # URL format: https://bucket.s3.region.amazonaws.com/KEY
            s3_key = s3_key.split(".amazonaws.com/", 1)[-1]

        _client().delete_object(Bucket=cfg["bucket"], Key=s3_key)
        logger.info(f"S3 delete OK: {s3_key}")
    except Exception as e:
        logger.warning(f"S3 delete failed (non-fatal): {e}")


def generate_presigned_url(s3_key: str, expires_in: int = 3600) -> Optional[str]:
    """
    Generate a pre-signed URL for temporary private access to a file.
    Useful if the bucket is fully private (not public-read).

    Args:
        s3_key:     S3 object key.
        expires_in: URL validity in seconds (default 1 hour).

    Returns:
        Pre-signed URL string, or None if S3 is not configured.
    """
    if not _is_configured():
        return None
    try:
        cfg = _get_cfg()
        url = _client().generate_presigned_url(
            "get_object",
            Params={"Bucket": cfg["bucket"], "Key": s3_key},
            ExpiresIn=expires_in,
        )
        return url
    except Exception as e:
        logger.warning(f"Presigned URL generation failed: {e}")
        return None


def is_s3_url(url: str) -> bool:
    """Return True if the given URL points to S3."""
    return ".s3." in url or ".s3.amazonaws.com" in url


def is_configured() -> bool:
    """Return True if S3 credentials are present in the environment."""
    return _is_configured()
