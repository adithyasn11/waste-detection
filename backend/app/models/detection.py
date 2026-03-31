from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from uuid import UUID


class DetectionBase(BaseModel):
    class_name: str           # general_waste | plastic_bag | plastic_bottle
    confidence: float         # 0.0 – 1.0
    bbox_x: Optional[float] = None   # normalized centre-x
    bbox_y: Optional[float] = None   # normalized centre-y
    bbox_w: Optional[float] = None   # normalized width
    bbox_h: Optional[float] = None   # normalized height


class DetectionResponse(DetectionBase):
    id: UUID
    report_id: UUID
    frame_number: Optional[int] = None     # video-only
    timestamp_ms: Optional[int] = None     # video-only
    created_at: datetime

    class Config:
        from_attributes = True


class FeedbackCreate(BaseModel):
    """User submits feedback on a detection result."""
    detection_id: UUID
    is_correct: bool
    suggested_class: Optional[str] = None
    comment: Optional[str] = None
