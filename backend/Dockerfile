FROM python:3.11-slim

WORKDIR /app

# System deps (minimal set for production)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Upgrade pip for faster installs
RUN pip install --no-cache-dir --upgrade pip setuptools wheel

# Install CPU-only PyTorch wheels first (Railway has no GPU)
COPY backend/requirements.txt .
RUN pip install --no-cache-dir \
    --index-url https://download.pytorch.org/whl/cpu \
    --extra-index-url https://pypi.org/simple \
    torch==2.10.0+cpu torchvision==0.25.0+cpu

# Install remaining Python deps (excluding torch/torchvision)
RUN grep -vE "^(torch|torchvision)==.*$" requirements.txt > requirements-runtime.txt && \
    pip install --no-cache-dir --only-binary :all: -r requirements-runtime.txt

# Copy app source
COPY backend . .

EXPOSE 8000

# Start with model download + uvicorn
CMD ["sh", "-c", "python download_model.py && python -m uvicorn main:app --host 0.0.0.0 --port 8000 --workers 1"]
