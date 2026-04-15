from fastapi import APIRouter, HTTPException, Depends, Query
from app.supabase_client import supabase_admin
from app.middleware.auth import get_current_user, validate_csrf
from typing import Any
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/notifications", tags=["Notifications"])


def _get_user_id(user: Any) -> str:
    user_id = getattr(user, "id", None)
    if user_id:
        return user_id
    if isinstance(user, dict) and user.get("id"):
        return str(user["id"])
    raise HTTPException(status_code=401, detail="Authentication required")


@router.get("")
async def list_notifications(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    unread_only: bool = Query(default=False),
    user=Depends(get_current_user),
):
    """Get the current user's notification inbox, newest first."""
    try:
        user_id = _get_user_id(user)

        q = (
            supabase_admin
            .table("notifications")
            .select("*", count="exact")
            .eq("user_id", user_id)
        )
        if unread_only:
            q = q.eq("is_read", False)

        resp = (
            q
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
        )
        notifications = resp.data or []
        count = resp.count or 0

        unread_resp = (
            supabase_admin
            .table("notifications")
            .select("id", count="exact")
            .eq("user_id", user_id)
            .eq("is_read", False)
            .execute()
        )
        unread_count = unread_resp.count or 0

        return {"notifications": notifications, "unread_count": unread_count, "count": count}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"list_notifications error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch notifications")


# IMPORTANT: literal route must be registered BEFORE /{notification_id}/read
# so FastAPI does not try to parse "read-all" as a UUID parameter.
@router.put("/read-all", dependencies=[Depends(validate_csrf)])
async def mark_all_read(user=Depends(get_current_user)):
    """Mark all unread notifications for the current user as read."""
    try:
        user_id = _get_user_id(user)
        unread_resp = (
            supabase_admin
            .table("notifications")
            .select("id", count="exact")
            .eq("user_id", user_id)
            .eq("is_read", False)
            .execute()
        )
        unread_count = unread_resp.count or 0
        if unread_count == 0:
            return {"status": "ok", "updated": 0}

        (
            supabase_admin
            .table("notifications")
            .update({"is_read": True})
            .eq("user_id", user_id)
            .eq("is_read", False)
            .execute()
        )
        return {"status": "ok", "updated": unread_count}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"mark_all_read error: {e}")
        raise HTTPException(status_code=500, detail="Failed to update notifications")


@router.put("/{notification_id}/read", dependencies=[Depends(validate_csrf)])
async def mark_read(
    notification_id: str,
    user=Depends(get_current_user),
):
    """Mark a single notification as read. Verifies ownership."""
    try:
        user_id = _get_user_id(user)
        existing = (
            supabase_admin
            .table("notifications")
            .select("id, is_read")
            .eq("id", notification_id)
            .eq("user_id", user_id)
            .execute()
        )
        if not existing.data or len(existing.data) == 0:
            raise HTTPException(status_code=404, detail="Notification not found")
        if existing.data[0].get("is_read"):
            return {"status": "ok", "already_read": True}

        supabase_admin.table("notifications").update({"is_read": True}).eq("id", notification_id).execute()
        return {"status": "ok"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"mark_read error: {e}")
        raise HTTPException(status_code=500, detail="Failed to update notification")
