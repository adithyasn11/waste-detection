# TODO: Finalize in Phase 5 — Automated Workflows
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from uuid import UUID


class NotificationResponse(BaseModel):
    id: UUID
    user_id: UUID
    title: str
    message: str
    type: str    # report_approved | report_rejected | cleanup_assigned |
                 # cleanup_completed | hotspot_alert | model_updated |
                 # system_announcement | feedback_received
    entity_type: Optional[str] = None
    entity_id: Optional[UUID] = None
    is_read: bool
    read_at: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True


class BroadcastNotification(BaseModel):
    title: str
    message: str


class TargetedNotification(BaseModel):
    user_id: UUID
    title: str
    message: str
