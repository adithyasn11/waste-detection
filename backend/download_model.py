import os
import sys

MODEL_PATH = os.getenv("MODEL_PATH", "model/best.pt")

def download_model():
    if os.path.exists(MODEL_PATH):
        print(f"[model] Found {MODEL_PATH} — skipping download.")
        return

    print(f"[model] {MODEL_PATH} not found — downloading from S3...")

    try:
        import boto3
    except ImportError:
        print("[model] boto3 not installed. Cannot download model.", file=sys.stderr)
        sys.exit(1)

    bucket = os.getenv("AWS_S3_BUCKET_NAME")
    region = os.getenv("AWS_S3_REGION", "ap-south-1")
    key_id = os.getenv("AWS_ACCESS_KEY_ID")
    secret = os.getenv("AWS_SECRET_ACCESS_KEY")

    if not all([bucket, key_id, secret]):
        print("[model] Missing AWS env vars. Cannot download model.", file=sys.stderr)
        sys.exit(1)

    os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)

    s3 = boto3.client(
        "s3",
        aws_access_key_id=key_id,
        aws_secret_access_key=secret,
        region_name=region,
    )

    s3.download_file(bucket, "models/best.pt", MODEL_PATH)
    print(f"[model] Downloaded to {MODEL_PATH} successfully.")


if __name__ == "__main__":
    download_model()
