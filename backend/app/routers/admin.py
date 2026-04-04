from fastapi import APIRouter, HTTPException, Depends, Query, Security, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.supabase_client import supabase, supabase_admin
from app.models.user import AdminUserUpdate
from app.models.report import ReportReject, ReportFlagSchema
from datetime import datetime, timezone
from typing import Optional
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
            .select("id, reporter_id, media_url, thumbnail_url, latitude, longitude, address, city, state, country, severity, primary_class, avg_confidence, total_objects, status, is_flagged, flag_reason, estimated_waste_kg, description, created_at")
            .order("created_at", desc=True)
        )
        if status:
            q = q.eq("status", status)
        resp = q.range(offset, offset + limit - 1).execute()
        return {"reports": resp.data or [], "count": len(resp.data or [])}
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
            "reviewed_by": admin["id"],
            "reviewed_at": now_iso,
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
            "review_note": body.reason,
            "reviewed_by": admin["id"],
            "reviewed_at": now_iso,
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
