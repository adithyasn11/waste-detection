# TODO: Finalize in Phase 5 — Automated Workflows
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from uuid import UUID


class CleanupCreate(BaseModel):
    hotspot_id: UUID
    priority: str = "medium"       # low | medium | high | critical
    estimated_waste: Optional[int] = None   # kg
    notes: Optional[str] = None
    due_at: Optional[datetime] = None


class CleanupAssign(BaseModel):
    user_id: UUID


class CleanupComplete(BaseModel):
    actual_waste: Optional[int] = None   # kg
    completion_photo_url: Optional[str] = None


class CleanupResponse(BaseModel):
    id: UUID
    hotspot_id: UUID
    assigned_to: Optional[UUID] = None
    created_by: UUID
    status: str                    # pending | in_progress | completed | cancelled
    priority: str
    estimated_waste: Optional[int] = None
    actual_waste: Optional[int] = None
    notes: Optional[str] = None
    completion_photo_url: Optional[str] = None
    created_at: datetime
    accepted_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    due_at: Optional[datetime] = None

    class Config:
        from_attributes = True
