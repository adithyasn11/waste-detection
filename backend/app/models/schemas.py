from pydantic import BaseModel, Field, field_validator
from typing import List, Literal, Optional


class DetectionSchema(BaseModel):
    class_name: str
    confidence: float
    bbox_x: Optional[float] = None
    bbox_y: Optional[float] = None
    bbox_w: Optional[float] = None
    bbox_h: Optional[float] = None


class ReportCreateSchema(BaseModel):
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
    detection_rating: Optional[int] = Field(default=None, ge=1, le=5)
    detection_feedback: Optional[str] = Field(default=None, max_length=1000)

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


class UserReportCreateSchema(BaseModel):
    """Report schema for the 'user' role — lat/lng are optional (may be unavailable on desktop)."""
    media_url: str
    media_type: str = "image"
    original_filename: Optional[str] = None
    file_size_bytes: Optional[int] = None

    latitude: Optional[float] = None
    longitude: Optional[float] = None
    address: Optional[str] = None

    description: Optional[str] = None
    severity: Literal["low", "medium", "high", "critical"] = "medium"
    source_type: Optional[str] = "user_submit"

    total_objects: int = 0
    primary_class: Optional[str] = None
    avg_confidence: Optional[float] = None

    detections: List[DetectionSchema] = []
    detection_rating: Optional[int] = Field(default=None, ge=1, le=5)
    detection_feedback: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("latitude")
    @classmethod
    def validate_latitude(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and not -90 <= v <= 90:
            raise ValueError("Latitude must be between -90 and 90")
        return v

    @field_validator("longitude")
    @classmethod
    def validate_longitude(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and not -180 <= v <= 180:
            raise ValueError("Longitude must be between -180 and 180")
        return v
