"""
Cleanup Tasks Router
====================

New ownership model (admin creates nothing):

  REPORTER creates a cleanup task (open)
    └── Users see all 'open' tasks, ONE user submits proof photo
          └── status → 'proof_submitted'  (locked to other users)
                └── Reporter CONFIRMS → status = 'completed'  (+5 trust pts to reporter)
                └── Reporter REJECTS  → status = 'open' again (proof cleared)

Status flow:
  open → proof_submitted → completed
                         → open  (on rejection)
  open → cancelled  (reporter cancels)
"""

from fastapi import APIRouter, HTTPException, Depends, Query, UploadFile, File
from pydantic import BaseModel
from typing import Optional
from app.supabase_client import supabase_admin
from app.middleware.auth import get_current_user, validate_csrf, require_role
from app.services.trust_service import award_points
from datetime import datetime, timezone
import logging
import tempfile
import os
import uuid

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/cleanup", tags=["Cleanup"])

REPORTER_FIELDS = (
    "id, created_by, title, description, location_name, address, latitude, longitude, "
    "priority, status, proof_photo_url, proof_photo_urls, garbage_photo_urls, "
    "submitted_by, submitted_at, "
    "confirmed_by, confirmed_at, rejected_reason, submitter_name, "
    "created_at, cancelled_at:completed_at"
)

PUBLIC_FIELDS = (
    "id, title, description, location_name, address, latitude, longitude, "
    "priority, status, created_at, created_by, garbage_photo_urls"
)


# ── Pydantic models ───────────────────────────────────────────────────────────

class CleanupCreate(BaseModel):
    title: str
    description: Optional[str] = None
    location_name: Optional[str] = None
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    priority: str = "medium"
    garbage_photo_urls: Optional[list[str]] = None
    report_id: Optional[str] = None  # link back to the originating report


class ProofSubmit(BaseModel):
    proof_photo_urls: Optional[list[str]] = None
    proof_photo_url: Optional[str] = None  # legacy single-url support

    @property
    def all_urls(self) -> list[str]:
        urls = list(self.proof_photo_urls or [])
        if self.proof_photo_url and self.proof_photo_url not in urls:
            urls = [self.proof_photo_url] + urls
        return urls


class RejectBody(BaseModel):
    reason: Optional[str] = None


# ── Reporter: upload garbage site images ──────────────────────────────────────

@router.post("/upload-garbage-images", dependencies=[Depends(validate_csrf)])
async def upload_garbage_images(
    files: list[UploadFile] = File(...),
    reporter=Depends(require_role("reporter")),
):
    """Reporter uploads garbage site images when creating a task. Returns list of URLs."""
    from app.services.storage_service import upload_file, is_configured
    if not is_configured():
        raise HTTPException(status_code=503, detail="Image storage not configured")
    if len(files) > 5:
        raise HTTPException(status_code=400, detail="Maximum 5 images allowed")

    urls = []
    for f in files:
        if f.content_type not in ("image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"):
            raise HTTPException(status_code=400, detail=f"Unsupported file type: {f.content_type}")
        suffix = f.filename.rsplit(".", 1)[-1] if "." in (f.filename or "") else "jpg"
        key = f"cleanup-garbage/{uuid.uuid4()}.{suffix}"
        with tempfile.NamedTemporaryFile(delete=False, suffix=f".{suffix}") as tmp:
            tmp.write(await f.read())
            tmp_path = tmp.name
        try:
            url = upload_file(tmp_path, key, f.content_type)
            urls.append(url)
        finally:
            os.unlink(tmp_path)
    return {"urls": urls}


# ── Reporter: create ──────────────────────────────────────────────────────────

@router.post("", dependencies=[Depends(validate_csrf)])
async def create_cleanup(
    body: CleanupCreate,
    reporter=Depends(require_role("reporter")),
):
    """Reporter creates a new cleanup task visible to all users."""
    try:
        row = {
            "created_by": reporter["id"],
            "title": body.title.strip(),
            "description": body.description,
            "location_name": body.location_name,
            "address": body.address,
            "latitude": body.latitude,
            "longitude": body.longitude,
            "priority": body.priority,
            "status": "open",
            "garbage_photo_urls": body.garbage_photo_urls or [],
        }
        if body.report_id:
            row["report_id"] = body.report_id

        # Reverse geocode if address not provided but coordinates are
        if not body.address and body.latitude is not None and body.longitude is not None:
            try:
                from app.services.geocode_service import reverse_geocode
                address_str = await reverse_geocode(body.latitude, body.longitude)
                row["address"] = address_str
            except Exception:
                pass  # non-fatal

        resp = supabase_admin.table("cleanup_tasks").insert(row).execute()
        if not resp.data:
            raise HTTPException(status_code=500, detail="Failed to create cleanup task")
        return {"status": "created", "task": resp.data[0]}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"create_cleanup error: {e}")
        raise HTTPException(status_code=500, detail="Failed to create cleanup task")


# ── Reporter: list own created tasks ─────────────────────────────────────────

@router.get("/my")
async def my_created_cleanups(
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    status: Optional[str] = Query(default=None),
    reporter=Depends(require_role("reporter")),
):
    """Returns all cleanup tasks created by the authenticated reporter."""
    try:
        q = (
            supabase_admin
            .table("cleanup_tasks")
            .select(
                "id, created_by, title, description, location_name, address, latitude, longitude, "
                "priority, status, proof_photo_url, proof_photo_urls, garbage_photo_urls, "
                "submitted_by, submitted_at, report_id, "
                "confirmed_by, confirmed_at, rejected_reason, submitter_name, created_at"
            )
            .eq("created_by", reporter["id"])
            .order("created_at", desc=True)
        )
        if status:
            q = q.eq("status", status)
        resp = q.range(offset, offset + limit - 1).execute()
        return {"tasks": resp.data or [], "count": len(resp.data or [])}
    except Exception as e:
        logger.error(f"my_created_cleanups error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch your cleanup tasks")


# ── Reporter: get cleanup task linked to a report ────────────────────────────

@router.get("/by-report/{report_id}")
async def get_cleanup_by_report(
    report_id: str,
    reporter=Depends(require_role("reporter")),
):
    """Returns the cleanup task linked to a specific report, if any."""
    try:
        resp = (
            supabase_admin.table("cleanup_tasks")
            .select("id, status, title, created_at")
            .eq("report_id", report_id)
            .eq("created_by", reporter["id"])
            .limit(1)
            .execute()
        )
        task = resp.data[0] if resp.data else None
        return {"task": task}
    except Exception as e:
        logger.error(f"get_cleanup_by_report error: {e}")
        raise HTTPException(status_code=500, detail="Failed to check linked cleanup task")


# ── Reporter: update own task ─────────────────────────────────────────────────

@router.put("/{task_id}", dependencies=[Depends(validate_csrf)])
async def update_cleanup(
    task_id: str,
    body: CleanupCreate,
    reporter=Depends(require_role("reporter")),
):
    """Reporter edits their own open cleanup task."""
    try:
        task_resp = (
            supabase_admin.table("cleanup_tasks")
            .select("id, created_by, status")
            .eq("id", task_id)
            .single()
            .execute()
        )
        if not task_resp.data:
            raise HTTPException(status_code=404, detail="Task not found")
        task = task_resp.data
        if task["created_by"] != reporter["id"]:
            raise HTTPException(status_code=403, detail="You can only edit your own tasks")
        if task["status"] != "open":
            raise HTTPException(status_code=400, detail="Only open tasks can be edited")

        update_dict = {
            "title": body.title.strip(),
            "description": body.description,
            "location_name": body.location_name,
            "address": body.address,
            "latitude": body.latitude,
            "longitude": body.longitude,
            "priority": body.priority,
            "garbage_photo_urls": body.garbage_photo_urls or [],
        }

        resp = (
            supabase_admin.table("cleanup_tasks")
            .update(update_dict)
            .eq("id", task_id)
            .execute()
        )
        return {"status": "updated", "task": resp.data[0] if resp.data else {}}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"update_cleanup error: {e}")
        raise HTTPException(status_code=500, detail="Failed to update task")


# ── Reporter: cancel own task ─────────────────────────────────────────────────

@router.put("/{task_id}/cancel", dependencies=[Depends(validate_csrf)])
async def cancel_cleanup(
    task_id: str,
    reporter=Depends(require_role("reporter")),
):
    """Reporter cancels their own cleanup task."""
    try:
        task_resp = (
            supabase_admin.table("cleanup_tasks")
            .select("id, created_by, status")
            .eq("id", task_id)
            .single()
            .execute()
        )
        if not task_resp.data:
            raise HTTPException(status_code=404, detail="Task not found")
        task = task_resp.data
        if task["created_by"] != reporter["id"]:
            raise HTTPException(status_code=403, detail="You can only cancel your own tasks")
        if task["status"] == "completed":
            raise HTTPException(status_code=400, detail="Completed tasks cannot be cancelled")

        resp = (
            supabase_admin.table("cleanup_tasks")
            .update({"status": "cancelled"})
            .eq("id", task_id)
            .execute()
        )
        return {"status": "cancelled"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"cancel_cleanup error: {e}")
        raise HTTPException(status_code=500, detail="Failed to cancel task")


# ── Reporter: confirm proof (mark complete) ───────────────────────────────────

@router.put("/{task_id}/confirm", dependencies=[Depends(validate_csrf)])
async def confirm_proof(
    task_id: str,
    reporter=Depends(require_role("reporter")),
):
    """
    Reporter confirms that the proof photo is valid.
    Sets status = 'completed'. Awards +5 trust points to the reporter.
    """
    try:
        task_resp = (
            supabase_admin.table("cleanup_tasks")
            .select("id, created_by, status, submitted_by, title, report_id")
            .eq("id", task_id)
            .single()
            .execute()
        )
        if not task_resp.data:
            raise HTTPException(status_code=404, detail="Task not found")
        task = task_resp.data
        if task["created_by"] != reporter["id"]:
            raise HTTPException(status_code=403, detail="Only the reporter who created this task can confirm it")
        if task["status"] != "proof_submitted":
            raise HTTPException(status_code=400, detail="Task must be in proof_submitted state to confirm")

        now_iso = datetime.now(timezone.utc).isoformat()
        resp = (
            supabase_admin.table("cleanup_tasks")
            .update({
                "status": "completed",
                "confirmed_by": reporter["id"],
                "confirmed_at": now_iso,
            })
            .eq("id", task_id)
            .execute()
        )

        # If this task was created from a report, mark it resolved and remove its map pin
        if task.get("report_id"):
            report_id = task["report_id"]
            try:
                update_resp = supabase_admin.table("reports") \
                    .update({"status": "resolved"}) \
                    .eq("id", report_id) \
                    .execute()
                if not update_resp.data:
                    logger.error(f"Report {report_id} status update returned no rows — constraint or RLS issue?")
            except Exception as e:
                logger.error(f"Failed to mark report {report_id} as resolved: {e}")

            # Remove the map pin so the resolved site no longer appears on the live map
            try:
                supabase_admin.table("map_pins").delete().eq("report_id", report_id).execute()
            except Exception as e:
                logger.error(f"Failed to remove map pin for resolved report {report_id}: {e}")

        # Award trust points to the reporter who created and confirmed the task
        award_points(reporter["id"], "cleanup_completed")

        # Notify the user who submitted the proof
        submitter_id = task.get("submitted_by")
        if submitter_id:
            from app.services.notification_service import send_notification
            task_title = task.get("title", "a cleanup task")
            send_notification(
                user_id=submitter_id,
                notif_type="cleanup_proof_confirmed",
                title="Cleanup Proof Accepted ✅",
                message=f'Your proof submission for "{task_title}" was confirmed by the reporter. Great work!',
                entity_type="cleanup_task",
                entity_id=task_id,
            )

        return {"status": "confirmed", "task": resp.data[0] if resp.data else {}}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"confirm_proof error: {e}")
        raise HTTPException(status_code=500, detail="Failed to confirm task")


# ── Reporter: reject proof ────────────────────────────────────────────────────

@router.put("/{task_id}/reject", dependencies=[Depends(validate_csrf)])
async def reject_proof(
    task_id: str,
    body: RejectBody,
    reporter=Depends(require_role("reporter")),
):
    """
    Reporter rejects the proof photo. Task reopens so another user can submit.
    """
    try:
        task_resp = (
            supabase_admin.table("cleanup_tasks")
            .select("id, created_by, status, submitted_by, title")
            .eq("id", task_id)
            .single()
            .execute()
        )
        if not task_resp.data:
            raise HTTPException(status_code=404, detail="Task not found")
        task = task_resp.data
        if task["created_by"] != reporter["id"]:
            raise HTTPException(status_code=403, detail="Only the reporter who created this task can reject proof")
        if task["status"] != "proof_submitted":
            raise HTTPException(status_code=400, detail="Task must be in proof_submitted state to reject")

        submitter_id = task.get("submitted_by")
        task_title = task.get("title", "a cleanup task")

        resp = (
            supabase_admin.table("cleanup_tasks")
            .update({
                "status": "open",
                "proof_photo_url": None,
                "proof_photo_urls": [],
                "submitted_by": None,
                "submitted_at": None,
                "submitter_name": None,
                "rejected_reason": body.reason or "Proof not accepted",
            })
            .eq("id", task_id)
            .execute()
        )

        # Notify the user whose proof was rejected
        if submitter_id:
            from app.services.notification_service import send_notification
            reason_text = f" Reason: {body.reason}" if body.reason else ""
            send_notification(
                user_id=submitter_id,
                notif_type="cleanup_proof_rejected",
                title="Cleanup Proof Rejected ❌",
                message=f'Your proof for "{task_title}" was not accepted by the reporter.{reason_text} The task is now open again.',
                entity_type="cleanup_task",
                entity_id=task_id,
            )

        return {"status": "rejected", "task": resp.data[0] if resp.data else {}}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"reject_proof error: {e}")
        raise HTTPException(status_code=500, detail="Failed to reject task")


# ── Public / User: list open tasks ───────────────────────────────────────────

@router.get("")
async def list_open_cleanups(
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    priority: Optional[str] = Query(default=None),
    user=Depends(get_current_user),
):
    """
    Public list of open cleanup tasks. Visible to logged-in users.
    Only 'open' tasks are shown (not proof_submitted or completed).
    """
    try:
        q = (
            supabase_admin
            .table("cleanup_tasks")
            .select(
                "id, title, description, location_name, address, latitude, longitude, "
                "priority, status, created_at, created_by, rejected_reason, garbage_photo_urls"
            )
            .eq("status", "open")
            .order("created_at", desc=True)
        )
        if priority:
            q = q.eq("priority", priority)
        resp = q.range(offset, offset + limit - 1).execute()
        return {"tasks": resp.data or [], "count": len(resp.data or [])}
    except Exception as e:
        logger.error(f"list_open_cleanups error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch open cleanup tasks")


# ── User: upload proof images ─────────────────────────────────────────────────

@router.post("/{task_id}/upload-proof-images", dependencies=[Depends(validate_csrf)])
async def upload_proof_images(
    task_id: str,
    files: list[UploadFile] = File(...),
    user=Depends(get_current_user),
):
    """Upload 1-5 proof images to S3. Returns list of URLs."""
    from app.services.storage_service import upload_file, is_configured
    if not is_configured():
        raise HTTPException(status_code=503, detail="Image storage not configured")
    if len(files) > 5:
        raise HTTPException(status_code=400, detail="Maximum 5 images allowed")

    urls = []
    for f in files:
        if f.content_type not in ("image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"):
            raise HTTPException(status_code=400, detail=f"Unsupported file type: {f.content_type}")
        suffix = f.filename.rsplit(".", 1)[-1] if "." in (f.filename or "") else "jpg"
        key = f"cleanup-proof/{task_id}/{uuid.uuid4()}.{suffix}"
        with tempfile.NamedTemporaryFile(delete=False, suffix=f".{suffix}") as tmp:
            tmp.write(await f.read())
            tmp_path = tmp.name
        try:
            url = upload_file(tmp_path, key, f.content_type)
            urls.append(url)
        finally:
            os.unlink(tmp_path)
    return {"urls": urls}


# ── User: submit proof photo ──────────────────────────────────────────────────

@router.put("/{task_id}/submit-proof", dependencies=[Depends(validate_csrf)])
async def submit_proof(
    task_id: str,
    body: ProofSubmit,
    user=Depends(get_current_user),
):
    """
    Authenticated user (any role) submits a proof photo for an open cleanup task.
    Only allowed when task is 'open'. First submission locks the task to 'proof_submitted'.
    Subsequent users cannot submit while proof is under review.
    """
    try:
        task_resp = (
            supabase_admin.table("cleanup_tasks")
            .select("id, status, created_by, title")
            .eq("id", task_id)
            .single()
            .execute()
        )
        if not task_resp.data:
            raise HTTPException(status_code=404, detail="Cleanup task not found")
        task = task_resp.data

        if task["status"] != "open":
            if task["status"] == "proof_submitted":
                raise HTTPException(status_code=409, detail="Another user has already submitted proof. Please wait for the reporter's review.")
            elif task["status"] == "completed":
                raise HTTPException(status_code=409, detail="This cleanup task has already been completed.")
            else:
                raise HTTPException(status_code=400, detail="This task is not open for proof submission.")

        if task["created_by"] == user.id:
            raise HTTPException(status_code=403, detail="Reporters cannot submit proof for their own tasks.")

        # Fetch submitter's name from users table
        user_resp = (
            supabase_admin.table("users")
            .select("full_name, email")
            .eq("id", user.id)
            .single()
            .execute()
        )
        user_data = user_resp.data or {}
        submitter_name = user_data.get("full_name") or user_data.get("email", "Unknown")

        # Compute combined URL list (property doesn't work reliably in all Pydantic v2 modes)
        all_urls: list[str] = list(body.proof_photo_urls or [])
        if body.proof_photo_url and body.proof_photo_url not in all_urls:
            all_urls = [body.proof_photo_url] + all_urls
        now_iso = datetime.now(timezone.utc).isoformat()
        resp = (
            supabase_admin.table("cleanup_tasks")
            .update({
                "status": "proof_submitted",
                "proof_photo_urls": all_urls,
                "proof_photo_url": all_urls[0] if all_urls else None,  # keep legacy column
                "submitted_by": user.id,
                "submitted_at": now_iso,
                "submitter_name": submitter_name,
                "rejected_reason": None,  # clear any previous rejection message
            })
            .eq("id", task_id)
            .execute()
        )

        # Notify the reporter who created the task
        reporter_id = task.get("created_by")
        if reporter_id:
            from app.services.notification_service import send_notification
            task_title = task.get("title", "your cleanup task")
            send_notification(
                user_id=reporter_id,
                notif_type="cleanup_proof_submitted",
                title="Cleanup Proof Submitted 📸",
                message=f'{submitter_name} submitted proof for "{task_title}". Please review and confirm or reject.',
                entity_type="cleanup_task",
                entity_id=task_id,
            )

        return {"status": "proof_submitted", "task": resp.data[0] if resp.data else {}}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"submit_proof error: {e}")
        raise HTTPException(status_code=500, detail="Failed to submit proof")


# ── User: tasks where this user submitted proof ───────────────────────────────

@router.get("/submitted")
async def my_submitted_tasks(
    limit: int = Query(default=50, ge=1, le=100),
    user=Depends(get_current_user),
):
    """
    Returns all tasks where the authenticated user submitted proof.
    Used by the user-facing cleanups page to show 'My Submissions'.
    """
    try:
        uid = user.id if hasattr(user, "id") else user["id"]
        resp = (
            supabase_admin
            .table("cleanup_tasks")
            .select(
                "id, title, description, location_name, address, latitude, longitude, "
                "priority, status, proof_photo_url, proof_photo_urls, garbage_photo_urls, "
                "submitted_by, submitted_at, "
                "submitter_name, confirmed_at, rejected_reason, created_at"
            )
            .eq("submitted_by", uid)
            .order("submitted_at", desc=True)
            .limit(limit)
            .execute()
        )
        return {"tasks": resp.data or [], "count": len(resp.data or [])}
    except Exception as e:
        logger.error(f"my_submitted_tasks error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch your submitted tasks")


# ── User: get single task (to see status of submitted proof) ──────────────────

@router.get("/{task_id}")
async def get_cleanup_task(task_id: str, user=Depends(get_current_user)):
    """Get a single cleanup task. Submitter and task creator can see proof details."""
    try:
        resp = (
            supabase_admin.table("cleanup_tasks")
            .select(
                "id, created_by, title, description, location_name, address, latitude, longitude, "
                "priority, status, proof_photo_url, proof_photo_urls, garbage_photo_urls, "
                "submitted_by, submitted_at, "
                "confirmed_at, rejected_reason, submitter_name, created_at"
            )
            .eq("id", task_id)
            .single()
            .execute()
        )
        if not resp.data:
            raise HTTPException(status_code=404, detail="Task not found")
        task = resp.data
        uid = user.id if hasattr(user, "id") else user["id"]

        # Hide proof photos from users who are not the submitter or creator
        if task.get("submitted_by") != uid and task.get("created_by") != uid:
            task.pop("proof_photo_url", None)
            task.pop("proof_photo_urls", None)

        return task
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"get_cleanup_task error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch task")
