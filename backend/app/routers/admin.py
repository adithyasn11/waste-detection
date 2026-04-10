from fastapi import APIRouter, HTTPException, Depends, Query, Security, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.supabase_client import supabase, supabase_admin
from app.models.user import AdminUserUpdate
from app.models.report import ReportReject, ReportFlagSchema
from pydantic import BaseModel
from datetime import datetime, timezone
from typing import Optional, List
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/admin", tags=["Admin"])
_security = HTTPBearer(auto_error=False)  # Allow cookie fallback


# ── Auth dependency ───────────────────────────────────────────────────────────

async def require_admin(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Security(_security),
) -> dict:
    """Validates JWT and enforces admin role. Reads from cookie first, then header."""
    # Extract token from cookie (preferred) or Authorization header (fallback)
    token = request.cookies.get("wv_access_token")
    if not token and credentials and credentials.credentials:
        token = credentials.credentials
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required")
    try:
        user_resp = supabase.auth.get_user(token)
        if not user_resp or not user_resp.user:
            raise HTTPException(status_code=401, detail="Invalid auth token")
        auth_user = user_resp.user

        row_resp = (
            supabase_admin
            .table("users")
            .select("role, is_suspended")
            .eq("id", auth_user.id)
            .execute()
        )
        row = row_resp.data[0] if row_resp.data else {}

        if row.get("is_suspended"):
            raise HTTPException(status_code=403, detail="Account suspended")
        if row.get("role") != "admin":
            raise HTTPException(status_code=403, detail="Admin access required")

        return {"id": auth_user.id, "email": auth_user.email, "role": "admin"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Authentication failed: {str(e)}")


def _log_action(admin_id: str, action: str, target_id: str = None):
    """Best-effort insert into admin_logs."""
    try:
        supabase_admin.table("admin_logs").insert({
            "admin_id": admin_id,
            "action": action,
            "target_id": target_id,
        }).execute()
    except Exception:
        pass


# ── Users ─────────────────────────────────────────────────────────────────────

@router.get("/users")
async def list_users(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    role: str = Query(default=None),
    admin: dict = Depends(require_admin),
):
    """Paginated list of all users. Optional role filter."""
    try:
        q = supabase_admin.table("users").select("*").order("created_at", desc=True)
        if role:
            q = q.eq("role", role)
        resp = q.range(offset, offset + limit - 1).execute()
        return {"users": resp.data or [], "count": len(resp.data or [])}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/users/{user_id}")
async def get_user(user_id: str, admin: dict = Depends(require_admin)):
    """Get a single user by ID."""
    try:
        resp = supabase_admin.table("users").select("*").eq("id", user_id).single().execute()
        if not resp.data:
            raise HTTPException(status_code=404, detail="User not found")
        return resp.data
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/users/{user_id}")
async def update_user(
    user_id: str,
    body: AdminUserUpdate,
    admin: dict = Depends(require_admin),
):
    """Update role, suspension, verification, trust tier/points for any user."""
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    if not patch:
        raise HTTPException(status_code=400, detail="No fields to update")
    # When admin verifies a reporter, also mark their profile as complete
    if patch.get("reporter_verified") is True:
        patch["profile_complete"] = True
    try:
        resp = supabase_admin.table("users").update(patch).eq("id", user_id).execute()
        if not resp.data:
            raise HTTPException(status_code=404, detail="User not found")
        _log_action(admin["id"], f"update_user:{','.join(patch.keys())}", user_id)
        return {"status": "updated", "user": resp.data[0]}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Reports ───────────────────────────────────────────────────────────────────

@router.get("/reports")
async def list_all_reports(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    status: str = Query(default=None),
    admin: dict = Depends(require_admin),
):
    """All reports regardless of status. Optional status filter."""
    try:
        q = (
            supabase_admin
            .table("reports")
            .select("id, reporter_id, image_url, latitude, longitude, address, city, state, country, severity, status, is_flagged, flag_reason, estimated_waste_kg, description, source_type, created_at, detections(class_name, confidence)")
            .order("created_at", desc=True)
        )
        if status:
            q = q.eq("status", status)
        resp = q.range(offset, offset + limit - 1).execute()
        # Normalize to expected shape
        reports = []
        for r in (resp.data or []):
            dets = r.pop("detections", None) or []
            total_objects = len(dets)
            avg_confidence = round(sum(d["confidence"] for d in dets) / total_objects, 4) if total_objects else None
            classes = [d["class_name"] for d in dets]
            primary_class = max(set(classes), key=classes.count) if classes else None
            reports.append({
                **r,
                "media_url": r.get("image_url"),
                "thumbnail_url": r.get("image_url"),
                "primary_class": primary_class,
                "avg_confidence": avg_confidence,
                "total_objects": total_objects,
            })
        return {"reports": reports, "count": len(reports)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/reports/{report_id}/approve")
async def approve_report(report_id: str, admin: dict = Depends(require_admin)):
    """Approve a report: set status=approved, log action, update analytics."""
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        # Fetch reporter_id for analytics update
        report_resp = (
            supabase_admin.table("reports")
            .select("reporter_id, estimated_waste_kg")
            .eq("id", report_id)
            .single()
            .execute()
        )
        if not report_resp.data:
            raise HTTPException(status_code=404, detail="Report not found")
        reporter_id = report_resp.data["reporter_id"]
        waste_kg = report_resp.data.get("estimated_waste_kg") or 0

        supabase_admin.table("reports").update({
            "status": "approved",
        }).eq("id", report_id).execute()

        supabase_admin.table("report_actions").insert({
            "report_id": report_id,
            "action_type": "approved",
            "performed_by": admin["id"],
        }).execute()

        # Update analytics: last_report_at + total_waste_kg
        try:
            a_resp = (
                supabase_admin.table("analytics")
                .select("total_waste_kg")
                .eq("user_id", reporter_id)
                .single()
                .execute()
            )
            if a_resp.data:
                current_kg = a_resp.data.get("total_waste_kg") or 0
                supabase_admin.table("analytics").update({
                    "last_report_at": now_iso,
                    "total_waste_kg": current_kg + waste_kg,
                }).eq("user_id", reporter_id).execute()
        except Exception:
            pass

        _log_action(admin["id"], "approve_report", report_id)
        return {"status": "approved", "report_id": report_id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/reports/{report_id}/reject")
async def reject_report(
    report_id: str,
    body: ReportReject,
    admin: dict = Depends(require_admin),
):
    """Reject a report with a reason."""
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        resp = supabase_admin.table("reports").select("id").eq("id", report_id).single().execute()
        if not resp.data:
            raise HTTPException(status_code=404, detail="Report not found")

        supabase_admin.table("reports").update({
            "status": "rejected",
        }).eq("id", report_id).execute()

        supabase_admin.table("report_actions").insert({
            "report_id": report_id,
            "action_type": "rejected",
            "performed_by": admin["id"],
            "notes": body.reason,
        }).execute()

        _log_action(admin["id"], "reject_report", report_id)
        return {"status": "rejected", "report_id": report_id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/reports/{report_id}/flag")
async def flag_report(
    report_id: str,
    body: ReportFlagSchema,
    admin: dict = Depends(require_admin),
):
    """Flag a report with a reason."""
    try:
        resp = supabase_admin.table("reports").select("id").eq("id", report_id).single().execute()
        if not resp.data:
            raise HTTPException(status_code=404, detail="Report not found")

        supabase_admin.table("reports").update({
            "is_flagged": True,
            "flag_reason": body.flag_reason,
            "status": "flagged",
        }).eq("id", report_id).execute()

        supabase_admin.table("report_actions").insert({
            "report_id": report_id,
            "action_type": "flagged",
            "performed_by": admin["id"],
            "notes": body.flag_reason,
        }).execute()

        _log_action(admin["id"], "flag_report", report_id)
        return {"status": "flagged", "report_id": report_id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Stats ─────────────────────────────────────────────────────────────────────

@router.get("/stats")
async def get_stats(admin: dict = Depends(require_admin)):
    """Aggregate dashboard statistics."""
    try:
        def count(table, filters=None):
            q = supabase_admin.table(table).select("id", count="exact")
            if filters:
                for k, v in filters.items():
                    q = q.eq(k, v)
            return q.execute().count or 0

        # cleanup_tasks only has: id, report_id, assigned_to, status, created_at, completed_at
        return {
            "total_reports":     count("reports"),
            "pending_reports":   count("reports", {"status": "pending"}),
            "approved_reports":  count("reports", {"status": "approved"}),
            "rejected_reports":  count("reports", {"status": "rejected"}),
            "flagged_reports":   count("reports", {"status": "flagged"}),
            "total_users":       count("users"),
            "total_cleanups":    count("cleanup_tasks", {"status": "completed"}),
            "active_cleanups":   count("cleanup_tasks", {"status": "in_progress"}),
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Logs ──────────────────────────────────────────────────────────────────────

@router.get("/logs")
async def get_logs(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    admin: dict = Depends(require_admin),
):
    """Paginated admin activity log."""
    try:
        resp = (
            supabase_admin
            .table("admin_logs")
            .select("*")
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
        )
        return {"logs": resp.data or [], "count": len(resp.data or [])}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Cleanup Tasks ────────────────────────────────────────────────────────────

class CleanupCreate(BaseModel):
    report_id: Optional[str] = None
    hotspot_id: Optional[str] = None
    assigned_to: Optional[str] = None
    priority: str = "medium"
    notes: Optional[str] = None
    due_at: Optional[str] = None


@router.get("/cleanup")
async def admin_list_cleanup(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    status: str = Query(default=None),
    admin: dict = Depends(require_admin),
):
    """All cleanup tasks for admin view."""
    try:
        q = (
            supabase_admin
            .table("cleanup_tasks")
            .select("*")
            .order("created_at", desc=True)
        )
        if status:
            q = q.eq("status", status)
        resp = q.range(offset, offset + limit - 1).execute()
        return {"tasks": resp.data or [], "count": len(resp.data or [])}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/cleanup")
async def admin_create_cleanup(
    body: CleanupCreate,
    admin: dict = Depends(require_admin),
):
    """Create a new cleanup task."""
    try:
        row: dict = {
            "status": "pending",
            "priority": body.priority or "medium",
        }
        if body.report_id:
            row["report_id"] = body.report_id
        if body.assigned_to:
            row["assigned_to"] = body.assigned_to
            row["status"] = "assigned"
        if body.notes:
            row["notes"] = body.notes
        if body.due_at:
            row["due_at"] = body.due_at

        resp = supabase_admin.table("cleanup_tasks").insert(row).execute()
        _log_action(admin["id"], "create_cleanup", resp.data[0]["id"] if resp.data else None)
        return {"status": "created", "task": resp.data[0] if resp.data else {}}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/cleanup/{task_id}/cancel")
async def admin_cancel_cleanup(task_id: str, admin: dict = Depends(require_admin)):
    """Cancel a cleanup task."""
    try:
        resp = supabase_admin.table("cleanup_tasks").update({
            "status": "cancelled",
        }).eq("id", task_id).execute()
        if not resp.data:
            raise HTTPException(status_code=404, detail="Task not found")
        _log_action(admin["id"], "cancel_cleanup", task_id)
        return {"status": "cancelled", "task_id": task_id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Feedback ─────────────────────────────────────────────────────────────────

@router.get("/feedback")
async def admin_list_feedback(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    reviewed: Optional[bool] = Query(default=None),
    admin: dict = Depends(require_admin),
):
    """All detection feedback for admin review."""
    try:
        q = (
            supabase_admin
            .table("feedback")
            .select("*")
            .order("created_at", desc=True)
        )
        if reviewed is not None:
            q = q.eq("admin_reviewed", reviewed)
        resp = q.range(offset, offset + limit - 1).execute()
        return {"feedback": resp.data or [], "count": len(resp.data or [])}
    except Exception as e:
        # feedback table may not exist yet
        logger.warning(f"Feedback table error: {e}")
        return {"feedback": [], "count": 0}


class FeedbackReview(BaseModel):
    admin_reviewed: bool = True
    mark_for_retrain: bool = False


@router.put("/feedback/{feedback_id}/review")
async def admin_review_feedback(
    feedback_id: str,
    body: FeedbackReview,
    admin: dict = Depends(require_admin),
):
    """Mark feedback as reviewed, optionally flag for retraining."""
    try:
        resp = supabase_admin.table("feedback").update({
            "admin_reviewed": body.admin_reviewed,
            "mark_for_retrain": body.mark_for_retrain,
            "reviewed_by": admin["id"],
            "reviewed_at": datetime.now(timezone.utc).isoformat(),
        }).eq("id", feedback_id).execute()
        if not resp.data:
            raise HTTPException(status_code=404, detail="Feedback not found")
        _log_action(admin["id"], "review_feedback", feedback_id)
        return {"status": "reviewed", "feedback": resp.data[0]}
    except HTTPException:
        raise
    except Exception as e:
        logger.warning(f"Feedback review error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ── Verification Requests ────────────────────────────────────────────────────

@router.get("/verification-requests")
async def list_verification_requests(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    admin: dict = Depends(require_admin),
):
    """List reporters who have requested verification."""
    try:
        resp = (
            supabase_admin
            .table("users")
            .select("*")
            .eq("role", "reporter")
            .eq("verification_requested", True)
            .eq("reporter_verified", False)
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
        )
        return {"users": resp.data or [], "count": len(resp.data or [])}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Analytics enhanced ───────────────────────────────────────────────────────

@router.get("/analytics/overview")
async def analytics_overview(admin: dict = Depends(require_admin)):
    """Enhanced analytics data for charts."""
    try:
        # Reports — only use columns that exist: id, status, severity, created_at
        reports_resp = supabase_admin.table("reports").select(
            "id, status, severity, created_at"
        ).execute()
        reports = reports_resp.data or []

        severity_counts: dict = {}
        status_counts: dict = {}
        for r in reports:
            sev = r.get("severity") or "low"
            severity_counts[sev] = severity_counts.get(sev, 0) + 1
            st = r.get("status") or "pending"
            status_counts[st] = status_counts.get(st, 0) + 1

        # Users by role
        users_resp = supabase_admin.table("users").select("id, role, created_at").execute()
        users = users_resp.data or []
        role_counts: dict = {}
        for u in users:
            role = u.get("role") or "user"
            role_counts[role] = role_counts.get(role, 0) + 1

        return {
            "total_reports": len(reports),
            "total_users": len(users),
            "severity_breakdown": severity_counts,
            "class_breakdown": {},
            "status_breakdown": status_counts,
            "role_breakdown": role_counts,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
