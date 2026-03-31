from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from uuid import UUID


class UserBase(BaseModel):
    email: str  # EmailStr requires pydantic[email] — install when needed
    full_name: Optional[str] = None
    display_name: Optional[str] = None
    role: str = "user"


class UserCreate(UserBase):
    password: str  # Hashed by Supabase Auth — never stored plaintext in our DB


class UserUpdate(BaseModel):
    display_name: Optional[str] = None
    avatar_url: Optional[str] = None
    default_lat: Optional[float] = None
    default_lng: Optional[float] = None
    notify_hotspots: Optional[bool] = None


class UserResponse(UserBase):
    id: UUID
    avatar_url: Optional[str] = None
    is_suspended: bool = False
    default_lat: Optional[float] = None
    default_lng: Optional[float] = None
    notify_hotspots: bool = True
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
