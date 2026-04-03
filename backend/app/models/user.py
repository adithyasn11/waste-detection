from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from uuid import UUID


class UserBase(BaseModel):
    email: str
    full_name: Optional[str] = None
    display_name: Optional[str] = None
    role: str = "user"


class UserCreate(UserBase):
    password: str


class UserUpdate(BaseModel):
    display_name: Optional[str] = None
    avatar_url: Optional[str] = None
    default_lat: Optional[float] = None
    default_lng: Optional[float] = None
    notify_hotspots: Optional[bool] = None
    reporter_verified: Optional[bool] = None
    verification_requested: Optional[bool] = None


class UserResponse(UserBase):
    id: UUID
    avatar_url: Optional[str] = None
    is_suspended: bool = False
    reporter_verified: bool = False
    verification_requested: bool = False
    is_deleted: bool = False
    default_lat: Optional[float] = None
    default_lng: Optional[float] = None
    notify_hotspots: bool = True
    last_login_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    last_seen_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class UserPublic(BaseModel):
    """Safe public-facing user representation — no email exposed."""
    id: UUID
    display_name: Optional[str] = None
    role: str
    created_at: datetime


class AdminUserUpdate(BaseModel):
    """Fields an admin can update on any user."""
    role: Optional[str] = None
    is_suspended: Optional[bool] = None
    is_deleted: Optional[bool] = None
    reporter_verified: Optional[bool] = None
    trust_tier: Optional[str] = None
    trust_points: Optional[int] = None
