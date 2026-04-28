import os
import sys
from pathlib import Path

MODEL_PATH = os.getenv("MODEL_PATH", "model/best.pt")

def download_model():
    """Download YOLOv8 model from S3 if not present."""
    # Ensure model directory exists
    Path(MODEL_PATH).parent.mkdir(parents=True, exist_ok=True)

    # If model exists, skip download
    if os.path.exists(MODEL_PATH):
        print(f"[model] Found {MODEL_PATH} — skipping download.")
        return True

    print(f"[model] {MODEL_PATH} not found — attempting download from S3...")

    # Check required environment variables
    bucket = os.getenv("AWS_S3_BUCKET_NAME")
    key_id = os.getenv("AWS_ACCESS_KEY_ID")
    secret = os.getenv("AWS_SECRET_ACCESS_KEY")
    
    # If any required env var is missing, allow startup anyway (local model may exist)
    if not all([bucket, key_id, secret]):
        print("[model] ⚠️  AWS credentials not configured. Proceeding with local model if available.")
        return os.path.exists(MODEL_PATH)

    try:
        import boto3
    except ImportError:
        print("[model] ⚠️  boto3 not installed. Proceeding with local model if available.")
        return os.path.exists(MODEL_PATH)

    try:
        region = os.getenv("AWS_S3_REGION", "ap-south-1")
        s3 = boto3.client(
            "s3",
            aws_access_key_id=key_id,
            aws_secret_access_key=secret,
            region_name=region,
        )
        s3.download_file(bucket, "models/best.pt", MODEL_PATH)
        print(f"[model] ✓ Downloaded to {MODEL_PATH} successfully.")
        return True
    except Exception as e:
        print(f"[model] ✗ Download failed: {e}")
        print("[model] ⚠️  Proceeding with local model if available.")
        return os.path.exists(MODEL_PATH)


if __name__ == "__main__":
    success = download_model()
    # Don't exit with error; allow startup to proceed
    # The main.py YOLOService will fail explicitly if model is missing
