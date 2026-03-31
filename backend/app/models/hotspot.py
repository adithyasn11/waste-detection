# TODO: Finalize in Phase 5 — Automated Workflows
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from uuid import UUID


class HotspotResponse(BaseModel):
    id: UUID
    latitude: float
    longitude: float
    total_reports: int
    total_waste: int
    severity_score: float
    dominant_class: Optional[str] = None
    radius_meters: float
    address: Optional[str] = None
    is_active: bool
    last_updated: datetime
    created_at: datetime

    class Config:
        from_attributes = True
