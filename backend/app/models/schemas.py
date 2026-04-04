from pydantic import BaseModel, field_validator
from typing import List, Literal, Optional
from uuid import UUID


class DetectionSchema(BaseModel):
    class_name: str
    confidence: float
    bbox_x: Optional[float] = None
    bbox_y: Optional[float] = None
    bbox_w: Optional[float] = None
    bbox_h: Optional[float] = None


class ReportCreateSchema(BaseModel):
    reporter_id: UUID
    media_url: str
    media_type: str = "image"
    thumbnail_url: Optional[str] = None
    original_filename: Optional[str] = None
    file_size_bytes: Optional[int] = None

    latitude: float
    longitude: float
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    country: Optional[str] = None

    description: Optional[str] = None
    severity: Literal["low", "medium", "high", "critical"] = "medium"
    tags: Optional[List[str]] = []
    source_type: Optional[str] = None

    total_objects: int = 0
    primary_class: Optional[str] = None
    avg_confidence: Optional[float] = None

    detections: List[DetectionSchema] = []

    @field_validator("latitude")
    @classmethod
    def validate_latitude(cls, v: float) -> float:
        if not -90 <= v <= 90:
            raise ValueError("Latitude must be between -90 and 90")
        return v

    @field_validator("longitude")
    @classmethod
    def validate_longitude(cls, v: float) -> float:
        if not -180 <= v <= 180:
            raise ValueError("Longitude must be between -180 and 180")
        return v
