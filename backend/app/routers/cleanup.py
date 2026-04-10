from fastapi import APIRouter, HTTPException, Depends, Query
from app.supabase_client import supabase_admin
from app.middleware.auth import get_current_user, validate_csrf
from app.models.cleanup import CleanupTaskComplete
from datetime import datetime, timezone
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/cleanup", tags=["Cleanup"])


@router.get("")
async def list_cleanup_tasks(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    """Public list of active (non-completed) cleanup tasks."""
    try:
        resp = (
            supabase_admin
            .table("cleanup_tasks")
            .select("id, report_id, assigned_to, status, priority, notes, due_at, created_at, completed_at, proof_image, reports(id, latitude, longitude, address, severity, image_url)")
            .not_.in_("status", ["completed", "cancelled"])
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
        )
        return {"tasks": resp.data or [], "count": len(resp.data or [])}
    except Exception as e:
        logger.error(f"list_cleanup_tasks error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch cleanup tasks")


# IMPORTANT: /my must be registered BEFORE /{task_id} routes
@router.get("/my")
async def my_cleanup_tasks(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: dict = Depends(get_current_user),
):
    """Returns cleanup tasks assigned to the authenticated user."""
    try:
        resp = (
            supabase_admin
            .table("cleanup_tasks")
            .select("id, report_id, assigned_to, status, priority, notes, due_at, created_at, completed_at, proof_image, reports(id, latitude, longitude, address, severity, image_url)")
            .eq("assigned_to", user.id)
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
        )
        return {"tasks": resp.data or [], "count": len(resp.data or [])}
    except Exception as e:
        logger.error(f"my_cleanup_tasks error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch your cleanup tasks")


@router.put("/{task_id}/accept", dependencies=[Depends(validate_csrf)])
async def accept_task(task_id: str, user: dict = Depends(get_current_user)):
    """
    Accept an assigned cleanup task.
    Sets status to 'in_progress' and assigns to current user if unassigned.
    """
    try:
        task_resp = (
            supabase_admin
            .table("cleanup_tasks")
            .select("id, status, assigned_to")
            .eq("id", task_id)
            .single()
            .execute()
        )
        if not task_resp.data:
            raise HTTPException(status_code=404, detail="Cleanup task not found")

        task = task_resp.data
        if task["status"] not in ("pending", "assigned"):
            raise HTTPException(status_code=400, detail="Task cannot be accepted in its current state")
        if task["assigned_to"] and task["assigned_to"] != user.id:
            raise HTTPException(status_code=403, detail="This task is assigned to someone else")

        update_resp = (
            supabase_admin
            .table("cleanup_tasks")
            .update({"status": "in_progress", "assigned_to": user.id})
            .eq("id", task_id)
            .execute()
        )
        return {"status": "ok", "task": update_resp.data[0] if update_resp.data else {}}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"accept_task error: {e}")
        raise HTTPException(status_code=500, detail="Failed to accept task")


@router.put("/{task_id}/complete", dependencies=[Depends(validate_csrf)])
async def complete_task(
    task_id: str,
    body: CleanupTaskComplete,
    user: dict = Depends(get_current_user),
):
    """
    Mark a cleanup task as completed with optional proof image.
    Bumps cleanups_completed in analytics for the user.
    """
    try:
        task_resp = (
            supabase_admin
            .table("cleanup_tasks")
            .select("id, status, assigned_to")
            .eq("id", task_id)
            .single()
            .execute()
        )
        if not task_resp.data:
            raise HTTPException(status_code=404, detail="Cleanup task not found")

        task = task_resp.data
        if task["status"] != "in_progress":
            raise HTTPException(status_code=400, detail="Task must be in_progress to complete")
        if task["assigned_to"] != user.id:
            raise HTTPException(status_code=403, detail="You are not assigned to this task")

        now_iso = datetime.now(timezone.utc).isoformat()
        update_data = {
            "status": "completed",
            "completed_at": now_iso,
        }
        if body.proof_image:
            update_data["proof_image"] = body.proof_image

        update_resp = (
            supabase_admin
            .table("cleanup_tasks")
            .update(update_data)
            .eq("id", task_id)
            .execute()
        )

        # Bump analytics.cleanups_completed — best effort
        try:
            analytics_resp = (
                supabase_admin
                .table("analytics")
                .select("cleanups_completed")
                .eq("user_id", user.id)
                .single()
                .execute()
            )
            if analytics_resp.data:
                current = analytics_resp.data.get("cleanups_completed", 0) or 0
                supabase_admin.table("analytics").update(
                    {"cleanups_completed": current + 1}
                ).eq("user_id", user.id).execute()
        except Exception:
            pass

        return {"status": "ok", "task": update_resp.data[0] if update_resp.data else {}}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"complete_task error: {e}")
        raise HTTPException(status_code=500, detail="Failed to complete task")
