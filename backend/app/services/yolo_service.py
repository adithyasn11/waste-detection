import os
from ultralytics import YOLO

class YOLOService:
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(YOLOService, cls).__new__(cls)
            # Try to load custom model, fallback to yolov8m
            model_path = os.getenv("MODEL_PATH", "model/best.pt")
            if not os.path.exists(model_path):
                # Fallback path if run from backend/
                fallback_path = "../yolov8m.pt"
                if os.path.exists(fallback_path):
                    cls._instance.model = YOLO(fallback_path)
                else:
                    # Will download yolov8m if not exists
                    cls._instance.model = YOLO("yolov8m.pt")
            else:
                cls._instance.model = YOLO(model_path)
        return cls._instance

    def detect(self, image_path: str):
        results = self.model(image_path)
        detections = []
        
        for result in results:
            boxes = result.boxes
            for box in boxes:
                c = int(box.cls)
                class_name = self.model.names[c]
                conf = float(box.conf)
                
                # xywhn gives normalized bounding box coordinates [x_center, y_center, width, height]
                bbox = box.xywhn[0].tolist() 
                
                detections.append({
                    "class_name": class_name,
                    "confidence": conf,
                    "bbox_x": bbox[0],
                    "bbox_y": bbox[1],
                    "bbox_w": bbox[2],
                    "bbox_h": bbox[3]
                })
        return detections

yolo_service = YOLOService()
