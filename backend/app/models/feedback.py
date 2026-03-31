# TODO: Finalize in Phase 7 — Community & Public Pages
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from uuid import UUID


class FeedbackCreate(BaseModel):
    detection_id: UUID
    is_correct: bool
    suggested_class: Optional[str] = None   # general_waste | plastic_bag | plastic_bottle
    comment: Optional[str] = None


class FeedbackResponse(BaseModel):
    id: UUID
    detection_id: UUID
    user_id: UUID
    is_correct: bool
    suggested_class: Optional[str] = None
    comment: Optional[str] = None
    flagged_for_retraining: bool = False
    created_at: datetime

    class Config:
        from_attributes = True
