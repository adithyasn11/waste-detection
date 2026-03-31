# TODO: Finalize in Phase 5 — Automated Workflows
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from uuid import UUID


class ModelVersionCreate(BaseModel):
    version_name: str          # e.g. "v3.0-yolov8m"
    architecture: str          # e.g. "YOLOv8m"
    model_url: str             # Supabase Storage URL to .pt file
    map50: Optional[float] = None
    map50_95: Optional[float] = None
    training_epochs: Optional[int] = None
    notes: Optional[str] = None


class ModelVersionResponse(BaseModel):
    id: UUID
    version_name: str
    architecture: str
    model_url: str
    map50: Optional[float] = None
    map50_95: Optional[float] = None
    training_epochs: Optional[int] = None
    notes: Optional[str] = None
    is_active: bool
    activated_at: Optional[datetime] = None
    created_at: datetime
    created_by: Optional[UUID] = None

    class Config:
        from_attributes = True
