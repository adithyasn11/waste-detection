FROM python:3.11-slim

# System libraries required by OpenCV and PyTorch
RUN apt-get update && apt-get install -y \
    libgl1 \
    libglib2.0-0 \
    libsm6 \
    libxrender1 \
    libxext6 \
    curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python deps first (layer cached unless requirements.txt changes)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy all backend source
COPY . .

EXPOSE 8000

# Download model from S3 if not present, then start server
CMD ["sh", "-c", "python download_model.py && python -m uvicorn main:app --host 0.0.0.0 --port 8000 --workers 1"]
