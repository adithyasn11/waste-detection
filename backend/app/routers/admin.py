from fastapi import APIRouter, HTTPException, Depends, Query, Security, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.supabase_client import supabase, supabase_admin
from app.models.user import AdminUserUpdate
from app.models.report import ReportReject, ReportFlagSchema
from app.middleware.auth import validate_csrf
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
            .select("id, reporter_id, image_url, latitude, longitude, address, city, state, country, severity, status, is_flagged, flag_reason, estimated_waste_kg, description, source_type, created_at, detections(class_name, confidence), users!reporter_id(role)")
            .order("created_at", desc=True)
        )
        if status:
            q = q.eq("status", status)
        resp = q.range(offset, offset + limit - 1).execute()
        # Normalize to expected shape
        reports = []
        for r in (resp.data or []):
            dets = r.pop("detections", None) or []
            user_data = r.pop("users", None)
            submitted_by_role = (user_data or {}).get("role", "user")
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
                "submitted_by_role": submitted_by_role,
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


@router.delete("/reports/{report_id}", dependencies=[Depends(validate_csrf)])
async def delete_report(report_id: str, admin: dict = Depends(require_admin)):
    """Permanently delete a report and its detections."""
    try:
        supabase_admin.table("detections").delete().eq("report_id", report_id).execute()
        supabase_admin.table("report_actions").delete().eq("report_id", report_id).execute()
        resp = supabase_admin.table("reports").delete().eq("id", report_id).execute()
        if not resp.data:
            raise HTTPException(status_code=404, detail="Report not found")
        _log_action(admin["id"], "delete_report", report_id)
        return {"deleted": True, "report_id": report_id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Admin Cleanup ─────────────────────────────────────────────────────────────

@router.get("/cleanup")
async def admin_list_cleanup(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    status: str = Query(default=None),
    admin: dict = Depends(require_admin),
):
    """All cleanup tasks with submitter/assignee info."""
    try:
        q = (
            supabase_admin.table("cleanup_tasks")
            .select(
                "id, title, description, location_name, address, latitude, longitude, "
                "priority, status, created_by, submitted_by, confirmed_by, "
                "proof_photo_url, proof_photo_urls, garbage_photo_urls, "
                "submitted_at, confirmed_at, completed_at, created_at, rejected_reason"
            )
            .order("created_at", desc=True)
        )
        if status:
            q = q.eq("status", status)
        resp = q.range(offset, offset + limit - 1).execute()
        return {"tasks": resp.data or [], "count": len(resp.data or [])}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/cleanup/{task_id}", dependencies=[Depends(validate_csrf)])
async def admin_delete_cleanup(task_id: str, admin: dict = Depends(require_admin)):
    """Admin deletes a cleanup task."""
    try:
        resp = supabase_admin.table("cleanup_tasks").delete().eq("id", task_id).execute()
        if not resp.data:
            raise HTTPException(status_code=404, detail="Task not found")
        _log_action(admin["id"], "delete_cleanup_task", task_id)
        return {"deleted": True, "task_id": task_id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/cleanup/{task_id}/cancel", dependencies=[Depends(validate_csrf)])
async def admin_cancel_cleanup(task_id: str, admin: dict = Depends(require_admin)):
    """Admin force-cancels a cleanup task."""
    try:
        resp = supabase_admin.table("cleanup_tasks").update({"status": "cancelled"}).eq("id", task_id).execute()
        if not resp.data:
            raise HTTPException(status_code=404, detail="Task not found")
        _log_action(admin["id"], "cancel_cleanup_task", task_id)
        return {"status": "cancelled", "task_id": task_id}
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
            "total_reports":          count("reports"),
            "pending_reports":        count("reports", {"status": "pending"}),
            "approved_reports":       count("reports", {"status": "approved"}),
            "rejected_reports":       count("reports", {"status": "rejected"}),
            "flagged_reports":        count("reports", {"status": "flagged"}),
            "total_users":            count("users"),
            "total_cleanups":         count("cleanup_tasks", {"status": "completed"}),
            "open_cleanups":          count("cleanup_tasks", {"status": "open"}),
            "proof_pending_cleanups": count("cleanup_tasks", {"status": "proof_submitted"}),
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


# ── Analytics / Comprehensive Report ─────────────────────────────────────────

@router.get("/analytics/overview")
async def analytics_overview(admin: dict = Depends(require_admin)):
    """Comprehensive platform analytics for the admin report page."""
    from collections import defaultdict

    try:
        # ── Reports ─────────────────────────────────────────────────────────────
        reports_resp = supabase_admin.table("reports").select(
            "id, status, severity, created_at, estimated_waste_kg, city, reporter_id"
        ).execute()
        reports = reports_resp.data or []

        severity_counts: dict = defaultdict(int)
        status_counts: dict = defaultdict(int)
        monthly_reports: dict = defaultdict(int)
        total_waste_kg = 0.0
        cities: dict = defaultdict(int)

        for r in reports:
            sev = r.get("severity") or "low"
            severity_counts[sev] += 1
            st = r.get("status") or "pending"
            status_counts[st] += 1
            total_waste_kg += float(r.get("estimated_waste_kg") or 0)
            month = (r.get("created_at") or "")[:7]  # "YYYY-MM"
            if month:
                monthly_reports[month] += 1
            city = r.get("city")
            if city:
                cities[city] += 1

        # Top 5 hotspot cities
        top_cities = sorted(cities.items(), key=lambda x: x[1], reverse=True)[:5]

        # Detection class breakdown
        det_resp = supabase_admin.table("detections").select("class_name").execute()
        class_counts: dict = defaultdict(int)
        for d in (det_resp.data or []):
            cls = d.get("class_name") or "unknown"
            class_counts[cls] += 1

        # ── Users ────────────────────────────────────────────────────────────────
        users_resp = supabase_admin.table("users").select("id, role, created_at").execute()
        users = users_resp.data or []
        role_counts: dict = defaultdict(int)
        monthly_users: dict = defaultdict(int)
        for u in users:
            role_counts[u.get("role") or "user"] += 1
            month = (u.get("created_at") or "")[:7]
            if month:
                monthly_users[month] += 1

        # ── Cleanup tasks ─────────────────────────────────────────────────────
        cleanup_resp = supabase_admin.table("cleanup_tasks").select(
            "id, status, priority, created_at, confirmed_at"
        ).execute()
        cleanups = cleanup_resp.data or []

        cleanup_status: dict = defaultdict(int)
        cleanup_priority: dict = defaultdict(int)
        monthly_cleanups: dict = defaultdict(int)
        completed_cleanups = 0

        for c in cleanups:
            st = c.get("status") or "open"
            cleanup_status[st] += 1
            pri = c.get("priority") or "medium"
            cleanup_priority[pri] += 1
            month = (c.get("created_at") or "")[:7]
            if month:
                monthly_cleanups[month] += 1
            if st == "completed":
                completed_cleanups += 1

        # ── Campaigns ────────────────────────────────────────────────────────
        try:
            camp_resp = supabase_admin.table("cleanup_campaigns").select("id, status").execute()
            campaigns = camp_resp.data or []
            campaign_status: dict = defaultdict(int)
            for c in campaigns:
                campaign_status[c.get("status") or "active"] += 1
        except Exception:
            campaigns = []
            campaign_status = {}

        # ── Engagement rate ───────────────────────────────────────────────────
        approved = status_counts.get("approved", 0)
        total_r = len(reports)
        approval_rate = round((approved / total_r) * 100, 1) if total_r else 0

        # ── Monthly timeline (last 12 months) ────────────────────────────────
        import calendar
        from datetime import date

        today = date.today()
        months = []
        for i in range(11, -1, -1):
            month_offset = today.month - i - 1
            year = today.year + month_offset // 12
            month = month_offset % 12 + 1
            key = f"{year:04d}-{month:02d}"
            months.append({
                "month": key,
                "reports": monthly_reports.get(key, 0),
                "cleanups": monthly_cleanups.get(key, 0),
                "users": monthly_users.get(key, 0),
            })

        return {
            # Totals
            "total_reports": total_r,
            "total_users": len(users),
            "total_cleanups": len(cleanups),
            "total_campaigns": len(campaigns),
            "completed_cleanups": completed_cleanups,
            "total_waste_kg": round(total_waste_kg, 2),
            "plastic_bottles_equivalent": int(total_waste_kg / 0.025),
            "co2_saved_kg": round(total_waste_kg * 2.5, 2),
            "approval_rate": approval_rate,

            # Breakdowns
            "severity_breakdown": dict(severity_counts),
            "status_breakdown": dict(status_counts),
            "class_breakdown": dict(class_counts),
            "role_breakdown": dict(role_counts),
            "cleanup_status_breakdown": dict(cleanup_status),
            "cleanup_priority_breakdown": dict(cleanup_priority),
            "campaign_status_breakdown": dict(campaign_status),

            # Charts
            "monthly_timeline": months,
            "top_cities": [{"city": c, "count": n} for c, n in top_cities],
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
