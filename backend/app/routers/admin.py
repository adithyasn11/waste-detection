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


def _send_notification(
    user_id: str,
    notif_type: str,
    title: str,
    message: str,
    entity_type: str = None,
    entity_id: str = None,
):
    """Best-effort in-app notification via the notifications table."""
    try:
        payload = {
            "user_id": user_id,
            "type": notif_type,
            "title": title,
            "message": message,
            "is_read": False,
        }
        if entity_type:
            payload["entity_type"] = entity_type
        if entity_id:
            payload["entity_id"] = entity_id
        supabase_admin.table("notifications").insert(payload).execute()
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

        q = (
            supabase_admin
            .table("users")
            .select("*", count="exact")
            .order("created_at", desc=True)
        )
        if role:
            q = q.eq("role", role)
        resp = q.range(offset, offset + limit - 1).execute()
        return {"users": resp.data or [], "count": resp.count or 0}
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


@router.put("/users/{user_id}", dependencies=[Depends(validate_csrf)])
async def update_user(
    user_id: str,
    body: AdminUserUpdate,
    admin: dict = Depends(require_admin),
):
    """Update role, suspension, verification, trust tier/points for any user."""
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    explicit_reporter_verified = "reporter_verified" in patch
    if not patch:
        raise HTTPException(status_code=400, detail="No fields to update")
    try:
        existing_resp = (
            supabase_admin
            .table("users")
            .select("id, role, reporter_verified, verification_requested")
            .eq("id", user_id)
            .single()
            .execute()
        )
        existing = existing_resp.data
        if not existing:
            raise HTTPException(status_code=404, detail="User not found")

        target_role = patch.get("role", existing.get("role", "user"))

        if patch.get("is_suspended") is True:
            if user_id == admin["id"]:
                raise HTTPException(status_code=400, detail="Admin cannot suspend their own account")
            if existing.get("role") == "admin":
                raise HTTPException(status_code=400, detail="Admin accounts cannot be suspended")

        if "role" in patch and patch["role"] != "reporter":
            patch["reporter_verified"] = False
            patch["verification_requested"] = False
            patch["verification_revoked"] = False

        if explicit_reporter_verified:
            if target_role != "reporter":
                raise HTTPException(status_code=400, detail="Only reporter accounts can be verified")
            if patch["reporter_verified"] is True:
                # Approving: clear revoked flag and pending flag
                patch["profile_complete"] = True
                patch["verification_requested"] = False
                patch["verification_revoked"] = False
            else:
                # Revoking: mark as revoked so frontend can distinguish from "never applied"
                patch["verification_revoked"] = True
                patch["verification_requested"] = False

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
    submitted_by_role: str = Query(default=None),
    admin: dict = Depends(require_admin),
):
    """All reports regardless of status. Optional status and role filter."""
    try:
        role_filter = submitted_by_role  # avoid shadowing in loop below

        user_fields = "id, role, full_name, email, avatar_url, bio, location, organisation, phone, trust_tier, trust_points, reporter_verified, created_at"
        select_clause = (
            "id, reporter_id, image_url, latitude, longitude, address, city, state, "
            "country, severity, status, is_flagged, flag_reason, estimated_waste_kg, "
            "description, source_type, created_at, detections(class_name, confidence, bbox_x1, bbox_y1, bbox_x2, bbox_y2)"
        )
        if role_filter:
            select_clause += f", users!reporter_id!inner({user_fields})"
        else:
            select_clause += f", users!reporter_id({user_fields})"

        q = (
            supabase_admin
            .table("reports")
            .select(select_clause)
            .order("created_at", desc=True)
        )
        if status:
            q = q.eq("status", status)
        if role_filter:
            q = q.eq("users.role", role_filter)

        resp = q.range(offset, offset + limit - 1).execute()

        reports = []
        for r in (resp.data or []):
            dets = r.pop("detections", None) or []
            user_data = r.pop("users", None) or {}
            row_role = user_data.get("role", "user")
            total_objects = len(dets)
            avg_confidence = (
                round(sum(d["confidence"] for d in dets) / total_objects, 4)
                if total_objects else None
            )
            classes = [d["class_name"] for d in dets]
            primary_class = max(set(classes), key=classes.count) if classes else None
            # Build detections list for frontend
            detections_list = [
                {
                    "class_name": d["class_name"],
                    "confidence": d["confidence"],
                    "bbox_x1": d.get("bbox_x1"),
                    "bbox_y1": d.get("bbox_y1"),
                    "bbox_x2": d.get("bbox_x2"),
                    "bbox_y2": d.get("bbox_y2"),
                }
                for d in dets
            ]
            reports.append({
                **r,
                "media_url": r.get("image_url"),
                "thumbnail_url": r.get("image_url"),
                "primary_class": primary_class,
                "avg_confidence": avg_confidence,
                "total_objects": total_objects,
                "submitted_by_role": row_role,
                "detections": detections_list,
                "reporter_profile": {
                    "id": user_data.get("id", r.get("reporter_id")),
                    "full_name": user_data.get("full_name") or "Unknown User",
                    "email": user_data.get("email"),
                    "avatar_url": user_data.get("avatar_url"),
                    "role": row_role,
                    "bio": user_data.get("bio"),
                    "location": user_data.get("location"),
                    "organisation": user_data.get("organisation"),
                    "phone": user_data.get("phone"),
                    "trust_tier": user_data.get("trust_tier"),
                    "trust_points": user_data.get("trust_points"),
                    "reporter_verified": user_data.get("reporter_verified", False),
                    "member_since": user_data.get("created_at"),
                },
            })
        return {"reports": reports, "count": len(reports)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))



@router.put("/reports/{report_id}/approve")
async def approve_report(report_id: str, admin: dict = Depends(require_admin)):
    """Approve a report: set status=approved, notify submitter, log action, update analytics."""
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        # Fetch reporter_id + waste for analytics
        report_resp = (
            supabase_admin.table("reports")
            .select("reporter_id, estimated_waste_kg, address, city")
            .eq("id", report_id)
            .single()
            .execute()
        )
        if not report_resp.data:
            raise HTTPException(status_code=404, detail="Report not found")
        reporter_id = report_resp.data["reporter_id"]
        waste_kg = report_resp.data.get("estimated_waste_kg") or 0
        location = report_resp.data.get("city") or report_resp.data.get("address") or "your location"

        supabase_admin.table("reports").update({"status": "approved"}).eq("id", report_id).execute()

        supabase_admin.table("report_actions").insert({
            "report_id": report_id,
            "action_type": "approved",
            "performed_by": admin["id"],
        }).execute()

        # Notify submitter
        _send_notification(
            user_id=reporter_id,
            notif_type="report_approved",
            title="Report Approved ✅",
            message=f"Your waste report for {location} has been approved by an admin.",
            entity_type="report",
            entity_id=report_id,
        )

        # Update analytics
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
    """Reject a report with a reason and notify the submitter."""
    try:
        report_resp = (
            supabase_admin.table("reports")
            .select("reporter_id, city, address")
            .eq("id", report_id)
            .single()
            .execute()
        )
        if not report_resp.data:
            raise HTTPException(status_code=404, detail="Report not found")
        reporter_id = report_resp.data["reporter_id"]
        location = report_resp.data.get("city") or report_resp.data.get("address") or "your location"

        supabase_admin.table("reports").update({"status": "rejected"}).eq("id", report_id).execute()

        supabase_admin.table("report_actions").insert({
            "report_id": report_id,
            "action_type": "rejected",
            "performed_by": admin["id"],
            "notes": body.reason,
        }).execute()

        # Notify submitter with the reason
        _send_notification(
            user_id=reporter_id,
            notif_type="report_rejected",
            title="Report Rejected ❌",
            message=f"Your waste report for {location} was rejected. Reason: {body.reason}",
            entity_type="report",
            entity_id=report_id,
        )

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
    """Permanently delete a report (user report). No notification sent."""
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


class ReporterDeleteBody(BaseModel):
    reason: str = "Admin found an issue with your report"


@router.delete("/reports/{report_id}/reporter-delete", dependencies=[Depends(validate_csrf)])
async def delete_reporter_report(
    report_id: str,
    body: ReporterDeleteBody,
    admin: dict = Depends(require_admin),
):
    """Delete a reporter's report and notify them with the reason."""
    try:
        # Fetch reporter_id before deletion
        report_resp = (
            supabase_admin.table("reports")
            .select("reporter_id, city, address")
            .eq("id", report_id)
            .single()
            .execute()
        )
        if not report_resp.data:
            raise HTTPException(status_code=404, detail="Report not found")
        reporter_id = report_resp.data["reporter_id"]
        location = report_resp.data.get("city") or report_resp.data.get("address") or "an unknown location"

        supabase_admin.table("detections").delete().eq("report_id", report_id).execute()
        supabase_admin.table("report_actions").delete().eq("report_id", report_id).execute()
        supabase_admin.table("reports").delete().eq("id", report_id).execute()

        # Notify reporter about the deletion
        _send_notification(
            user_id=reporter_id,
            notif_type="report_deleted",
            title="Report Removed by Admin ⚠️",
            message=f"Your report for {location} was removed by an admin. Reason: {body.reason}",
            entity_type="report",
            entity_id=report_id,
        )

        _log_action(admin["id"], "delete_reporter_report", report_id)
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
    """Comprehensive audit log combining multiple tables."""
    try:
        limit_fetch = offset + limit
        all_logs = []

        # 1. Admin logs
        resp_admin = supabase_admin.table("admin_logs").select("*").order("created_at", desc=True).limit(limit_fetch).execute()
        for row in (resp_admin.data or []):
            all_logs.append(row)

        # 2. Reports created
        resp_reports = supabase_admin.table("reports").select("id, reporter_id, created_at").order("created_at", desc=True).limit(limit_fetch).execute()
        for r in (resp_reports.data or []):
            all_logs.append({
                "id": f"report_{r['id']}",
                "admin_id": r.get("reporter_id", ""),
                "action": "created_report",
                "target_id": r["id"],
                "created_at": r.get("created_at")
            })

        # 3. Users signed up
        resp_users = supabase_admin.table("users").select("id, role, created_at").order("created_at", desc=True).limit(limit_fetch).execute()
        for u in (resp_users.data or []):
            role = u.get("role") or "user"
            all_logs.append({
                "id": f"user_{u['id']}",
                "admin_id": u["id"],
                "action": f"{role}_signup",
                "target_id": u["id"],
                "created_at": u.get("created_at")
            })

        # 4. Cleanup tasks (created and completed)
        resp_cleanup = supabase_admin.table("cleanup_tasks").select("id, created_by, created_at, completed_at").order("created_at", desc=True).limit(limit_fetch).execute()
        for c in (resp_cleanup.data or []):
            all_logs.append({
                "id": f"cleanup_c_{c['id']}",
                "admin_id": c.get("created_by", ""),
                "action": "created_cleanup",
                "target_id": c["id"],
                "created_at": c.get("created_at")
            })
            if c.get("completed_at"):
                all_logs.append({
                    "id": f"cleanup_done_{c['id']}",
                    "admin_id": c.get("created_by", ""),
                    "action": "completed_cleanup",
                    "target_id": c["id"],
                    "created_at": c["completed_at"]
                })

        # Filter out records without valid created_at
        all_logs = [log for log in all_logs if log.get("created_at")]
        
        # Sort descending by created_at
        all_logs.sort(key=lambda x: x["created_at"], reverse=True)

        sliced_logs = all_logs[offset:offset + limit]

        return {"logs": sliced_logs, "count": len(all_logs)} # Using len(all_logs) as approx count for this window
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
        def _clean_text(value) -> str:
            text = str(value or "").strip()
            if not text:
                return ""
            if text.lower() in {"null", "none", "unknown", "n/a", "na"}:
                return ""
            return text

        def _location_label(report: dict) -> str:
            city = _clean_text(report.get("city"))
            if city:
                return city

            address = _clean_text(report.get("address"))
            if address:
                parts = [_clean_text(p) for p in address.split(",")]
                parts = [p for p in parts if p]
                if parts:
                    street_markers = (" road", " rd", " street", " st", " avenue", " ave", " lane", " ln", " drive", " dr", " highway", " hwy")
                    first = parts[0]
                    first_l = f" {first.lower()} "
                    if len(parts) > 1 and any(m in first_l for m in street_markers):
                        return parts[1][:80]
                    if first.lower().startswith("lat ") and len(parts) > 1:
                        return parts[1][:80]
                    return first[:80]

            lat = report.get("latitude")
            lng = report.get("longitude")
            if lat is not None and lng is not None:
                try:
                    return f"{float(lat):.3f}, {float(lng):.3f}"
                except (TypeError, ValueError):
                    return ""
            return ""

        def _safe_float(value) -> float:
            try:
                return float(value or 0)
            except (TypeError, ValueError):
                return 0.0

        waste_kg_per_object: dict[str, float] = {
            "plastic_bottle": 0.025,
            "plastic_bag": 0.008,
            "glass_bottle": 0.35,
            "can": 0.015,
            "cardboard": 0.20,
            "paper": 0.05,
            "styrofoam": 0.03,
            "tyre": 4.5,
            "battery": 0.20,
            "e_waste": 0.50,
            "general_waste": 0.15,
        }

        def _estimate_waste_from_classes(classes: dict) -> float:
            total = 0.0
            for cls, count in classes.items():
                try:
                    qty = int(float(count or 0))
                except (TypeError, ValueError):
                    qty = 0
                if qty <= 0:
                    continue
                total += qty * waste_kg_per_object.get(cls, waste_kg_per_object["general_waste"])
            return round(total, 3)

        # ── Users ────────────────────────────────────────────────────────────────
        users_resp = supabase_admin.table("users").select("id, role, created_at").execute()
        users = users_resp.data or []

        user_roles: dict = {}
        role_counts: dict = defaultdict(int)
        monthly_users: dict = defaultdict(int)
        for u in users:
            role = (u.get("role") or "").strip().lower() or "unknown"
            user_id = u.get("id")
            if user_id:
                user_roles[user_id] = role
            role_counts[role] += 1
            month = (u.get("created_at") or "")[:7]
            if month:
                monthly_users[month] += 1

        # ── Reports ─────────────────────────────────────────────────────────────
        reports_resp = supabase_admin.table("reports").select(
            "id, reporter_id, status, severity, is_flagged, created_at, estimated_waste_kg, city, address, latitude, longitude"
        ).execute()
        reports = reports_resp.data or []
        valid_report_ids = {r["id"] for r in reports if r.get("id")}
        approved_like_statuses = {"approved", "verified", "in_progress", "cleaned", "completed"}

        report_submitter_counts: dict = defaultdict(int)
        severity_counts: dict = defaultdict(int)
        status_counts: dict = defaultdict(int)
        monthly_reports: dict = defaultdict(int)
        report_estimated_waste_by_id: dict[str, float] = {}
        approved_reports_waste_kg = 0.0
        approved_like_report_ids = set()
        cities: dict = defaultdict(int)

        for r in reports:
            submitter_role = user_roles.get(r.get("reporter_id"), "unknown")
            report_submitter_counts[submitter_role] += 1

            report_id = r.get("id")
            sev = (r.get("severity") or "").strip().lower() or "unknown"
            severity_counts[sev] += 1
            st_raw = (r.get("status") or "").strip().lower()
            st = st_raw or ("flagged" if r.get("is_flagged") else "unknown")
            status_counts[st] += 1
            if report_id and st in approved_like_statuses:
                approved_like_report_ids.add(report_id)

            estimated_waste_kg = _safe_float(r.get("estimated_waste_kg"))
            if report_id and estimated_waste_kg > 0:
                report_estimated_waste_by_id[report_id] = estimated_waste_kg
            if st in approved_like_statuses:
                approved_reports_waste_kg += estimated_waste_kg

            month = (r.get("created_at") or "")[:7]  # "YYYY-MM"
            if month:
                monthly_reports[month] += 1
            location = _location_label(r)
            if location:
                cities[location] += 1

        # Top 5 hotspot locations
        top_cities = sorted(cities.items(), key=lambda x: x[1], reverse=True)[:5]

        # Detection class breakdown (all reports), with map-pin fallback for rows that
        # don't have per-detection entries.
        class_counts: dict = defaultdict(int)
        class_counts_for_waste: dict = defaultdict(int)
        reports_with_detection_rows = set()
        if valid_report_ids:
            det_resp = (
                supabase_admin
                .table("detections")
                .select("report_id, class_name")
                .in_("report_id", list(valid_report_ids))
                .execute()
            )
            for d in (det_resp.data or []):
                rid = d.get("report_id")
                if not rid:
                    continue
                reports_with_detection_rows.add(rid)
                cls = (d.get("class_name") or "").strip().lower() or "unknown"
                class_counts[cls] += 1
                if rid in approved_like_report_ids:
                    class_counts_for_waste[cls] += 1

        missing_detection_reports = valid_report_ids - reports_with_detection_rows
        if missing_detection_reports:
            pins_resp = (
                supabase_admin
                .table("map_pins")
                .select("report_id, primary_class, total_objects")
                .in_("report_id", list(missing_detection_reports))
                .execute()
            )
            for p in (pins_resp.data or []):
                try:
                    obj_count = int(float(p.get("total_objects") or 0))
                except (TypeError, ValueError):
                    obj_count = 0
                if obj_count <= 0:
                    continue
                cls = (p.get("primary_class") or "").strip().lower() or "unknown"
                class_counts[cls] += obj_count
                rid = p.get("report_id")
                if rid in approved_like_report_ids:
                    class_counts_for_waste[cls] += obj_count

        # ── Cleanup tasks ─────────────────────────────────────────────────────
        try:
            cleanup_resp = supabase_admin.table("cleanup_tasks").select(
                "id, status, priority, created_at, completed_at, report_id"
            ).execute()
            cleanups = cleanup_resp.data or []
        except Exception:
            cleanup_resp = supabase_admin.table("cleanup_tasks").select(
                "id, status, priority, created_at, completed_at"
            ).execute()
            cleanups = cleanup_resp.data or []

        cleanup_status: dict = defaultdict(int)
        cleanup_priority: dict = defaultdict(int)
        monthly_cleanups: dict = defaultdict(int)
        completed_cleanups = 0
        completed_cleanup_report_ids = set()

        for c in cleanups:
            st = (c.get("status") or "").strip().lower() or "unknown"
            cleanup_status[st] += 1
            pri = (c.get("priority") or "").strip().lower() or "unknown"
            cleanup_priority[pri] += 1
            # Use completed_at for monthly if available, else created_at
            ts = c.get("completed_at") or c.get("created_at")
            month = (ts or "")[:7]
            if month:
                monthly_cleanups[month] += 1
            if st == "completed":
                completed_cleanups += 1
                report_id = c.get("report_id")
                if report_id:
                    completed_cleanup_report_ids.add(report_id)

        # ── Campaigns ────────────────────────────────────────────────────────
        try:
            camp_resp = supabase_admin.table("cleanup_campaigns").select("id, status").execute()
            campaigns = camp_resp.data or []
            campaign_status: dict = defaultdict(int)
            for c in campaigns:
                st = (c.get("status") or "").strip().lower() or "unknown"
                campaign_status[st] += 1
        except Exception:
            campaigns = []
            campaign_status = {}

        # ── Waste from impact_log (source of truth for real waste removed) ──
        try:
            impact_resp = supabase_admin.table("impact_log").select("waste_kg").execute()
            impact_waste_kg = sum(
                _safe_float(e.get("waste_kg")) for e in (impact_resp.data or [])
            )
        except Exception:
            impact_waste_kg = 0.0

        cleanup_linked_waste_kg = sum(
            report_estimated_waste_by_id.get(rid, 0.0) for rid in completed_cleanup_report_ids
        )
        detection_estimated_waste_kg = _estimate_waste_from_classes(class_counts_for_waste)

        # Final waste source hierarchy (real cleaned → linked cleanup/report data → AI estimate)
        if impact_waste_kg > 0:
            final_waste_kg = impact_waste_kg
            waste_data_source = "impact_log"
        elif cleanup_linked_waste_kg > 0:
            final_waste_kg = cleanup_linked_waste_kg
            waste_data_source = "completed_cleanup_reports"
        elif approved_reports_waste_kg > 0:
            final_waste_kg = approved_reports_waste_kg
            waste_data_source = "approved_report_estimates"
        elif detection_estimated_waste_kg > 0:
            final_waste_kg = detection_estimated_waste_kg
            waste_data_source = "approved_detection_estimates"
        else:
            final_waste_kg = 0.0
            waste_data_source = "none"

        # Total AI-detected waste objects across all reports
        total_waste_objects = sum(class_counts.values())

        # ── Engagement rate ───────────────────────────────────────────────────
        approved = sum(status_counts.get(st, 0) for st in approved_like_statuses)
        total_r = len(reports)
        approval_rate = round((approved / total_r) * 100, 1) if total_r else 0

        # ── Monthly timeline (last 12 months) ────────────────────────────────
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
            "total_waste_kg": round(final_waste_kg, 2),
            "plastic_bottles_equivalent": int(final_waste_kg / 0.025) if final_waste_kg > 0 else 0,
            "co2_saved_kg": round(final_waste_kg * 2.5, 2),
            "waste_data_source": waste_data_source,
            "approval_rate": approval_rate,
            "total_waste_objects": total_waste_objects,

            # Breakdowns
            "severity_breakdown": dict(severity_counts),
            "status_breakdown": dict(status_counts),
            "class_breakdown": dict(class_counts),
            "role_breakdown": dict(role_counts),
            "report_submitter_breakdown": dict(report_submitter_counts),
            "cleanup_status_breakdown": dict(cleanup_status),
            "cleanup_priority_breakdown": dict(cleanup_priority),
            "campaign_status_breakdown": dict(campaign_status),

            # Charts
            "monthly_timeline": months,
            "top_cities": [{"city": c, "count": n} for c, n in top_cities],
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
