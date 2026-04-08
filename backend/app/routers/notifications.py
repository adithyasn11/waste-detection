from fastapi import APIRouter, HTTPException, Depends, Query
from app.supabase_client import supabase_admin
from app.middleware.auth import get_current_user, validate_csrf
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("")
async def list_notifications(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: dict = Depends(get_current_user),
):
    """Get the current user's notification inbox, newest first."""
    try:
        resp = (
            supabase_admin
            .table("notifications")
            .select("*")
            .eq("user_id", user["id"])
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
        )
        notifications = resp.data or []

        unread_resp = (
            supabase_admin
            .table("notifications")
            .select("id", count="exact")
            .eq("user_id", user["id"])
            .eq("is_read", False)
            .execute()
        )
        unread_count = unread_resp.count or 0

        return {"notifications": notifications, "unread_count": unread_count}
    except Exception as e:
        logger.error(f"list_notifications error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch notifications")


# IMPORTANT: literal route must be registered BEFORE /{notification_id}/read
# so FastAPI does not try to parse "read-all" as a UUID parameter.
@router.put("/read-all", dependencies=[Depends(validate_csrf)])
async def mark_all_read(user: dict = Depends(get_current_user)):
    """Mark all unread notifications for the current user as read."""
    try:
        resp = (
            supabase_admin
            .table("notifications")
            .update({"is_read": True})
            .eq("user_id", user["id"])
            .eq("is_read", False)
            .execute()
        )
        updated = len(resp.data) if resp.data else 0
        return {"status": "ok", "updated": updated}
    except Exception as e:
        logger.error(f"mark_all_read error: {e}")
        raise HTTPException(status_code=500, detail="Failed to update notifications")


@router.put("/{notification_id}/read", dependencies=[Depends(validate_csrf)])
async def mark_read(
    notification_id: str,
    user: dict = Depends(get_current_user),
):
    """Mark a single notification as read. Verifies ownership."""
    try:
        existing = (
            supabase_admin
            .table("notifications")
            .select("id, user_id")
            .eq("id", notification_id)
            .single()
            .execute()
        )
        if not existing.data:
            raise HTTPException(status_code=404, detail="Notification not found")
        if existing.data["user_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="Not your notification")

        supabase_admin.table("notifications").update({"is_read": True}).eq("id", notification_id).execute()
        return {"status": "ok"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"mark_read error: {e}")
        raise HTTPException(status_code=500, detail="Failed to update notification")
