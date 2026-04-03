from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from uuid import UUID


class NotificationResponse(BaseModel):
    id: UUID
    user_id: UUID
    title: Optional[str] = None
    message: Optional[str] = None
    is_read: bool = False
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
