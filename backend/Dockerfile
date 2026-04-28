FROM pytorch/pytorch:2.1.2-runtime-slim-bullseye

WORKDIR /app

# System deps (minimal, pytorch base already has most)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Upgrade pip for faster installs
RUN pip install --no-cache-dir --upgrade pip setuptools wheel

# Remove torch/torchvision from deps since they're in the base image
# Install only the remaining Python deps
COPY backend/requirements.txt .
RUN grep -v "^torch" requirements.txt | grep -v "^torchvision" > requirements-prod.txt && \
    pip install --no-cache-dir -r requirements-prod.txt

# Copy app source
COPY backend . .

EXPOSE 8000

# Start with model download + uvicorn
CMD ["sh", "-c", "python download_model.py && python -m uvicorn main:app --host 0.0.0.0 --port 8000 --workers 1"]
