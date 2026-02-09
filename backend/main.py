from fastapi import FastAPI, UploadFile, File
from ultralytics import YOLO
from dotenv import load_dotenv
import shutil
import os
import uuid

load_dotenv()

app = FastAPI()

model = YOLO("../runs/detect/waste_v2/weights/best.pt")

UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)


@app.get("/")
def root():
    return {"message": "Waste Detection API Running 🚀"}


@app.post("/detect")
async def detect_image(file: UploadFile = File(...)):

    file_id = str(uuid.uuid4())
    file_path = f"{UPLOAD_FOLDER}/{file_id}.jpg"

    # Save uploaded image
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # Run detection
    results = model(file_path)

    detections = []

    for box in results[0].boxes:
        detections.append({
            "class": model.names[int(box.cls)],
            "confidence": float(box.conf)
        })

    return {
        "total_objects": len(detections),
        "detections": detections
    }
