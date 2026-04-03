from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime
from uuid import UUID


class ReportSubmit(BaseModel):
    """Payload sent by Reporter when submitting a new report."""
    latitude: float
    longitude: float
    description: Optional[str] = None
    severity: str = "medium"      # low | medium | high | critical
    tags: Optional[List[str]] = []
    source_type: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    country: Optional[str] = None


class ReportResponse(BaseModel):
    id: UUID
    reporter_id: UUID
    media_type: str
    media_url: str
    thumbnail_url: Optional[str] = None
    latitude: float
    longitude: float
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    country: Optional[str] = None
    description: Optional[str] = None
    severity: str
    tags: Optional[List[str]] = []
    total_objects: int
    primary_class: Optional[str] = None
    avg_confidence: Optional[float] = None
    status: str                   # pending | approved | rejected | flagged
    review_note: Optional[str] = None
    source_type: Optional[str] = None
    is_flagged: bool = False
    flag_reason: Optional[str] = None
    verified_by: Optional[UUID] = None
    verified_at: Optional[datetime] = None
    estimated_waste_kg: Optional[float] = None
    area_covered: Optional[float] = None
    is_deleted: bool = False
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class ReportUpdate(BaseModel):
    """Fields a Reporter can edit while report is still pending."""
    description: Optional[str] = None
    severity: Optional[str] = None
    tags: Optional[List[str]] = None
    city: Optional[str] = None
    state: Optional[str] = None
    country: Optional[str] = None
    source_type: Optional[str] = None


class AdminReportUpdate(BaseModel):
    """Fields an Admin can edit before or during review."""
    description: Optional[str] = None
    severity: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    is_flagged: Optional[bool] = None
    flag_reason: Optional[str] = None
    estimated_waste_kg: Optional[float] = None
    area_covered: Optional[float] = None


class ReportReject(BaseModel):
    reason: str


class ReportFlagSchema(BaseModel):
    flag_reason: str


class ReportActionCreate(BaseModel):
    action_type: str   # approved | rejected | cleaned | flagged
    notes: Optional[str] = None
