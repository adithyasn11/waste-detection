from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from uuid import UUID


class CleanupTaskComplete(BaseModel):
    proof_image: Optional[str] = None


class CleanupTaskResponse(BaseModel):
    id: UUID
    report_id: UUID
    assigned_to: Optional[UUID] = None
    status: str          # assigned | in_progress | completed
    completed_at: Optional[datetime] = None
    proof_image: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True
