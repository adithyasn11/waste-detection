from fastapi import APIRouter, HTTPException, Depends, Query, Security, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.supabase_client import supabase, supabase_admin
from app.models.user import AdminUserUpdate
from app.models.report import ReportReject, ReportFlagSchema
from app.middleware.auth import validate_csrf
from app.services.notification_service import send_notification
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
    send_notification(
        user_id=user_id,
        notif_type=notif_type,
        title=title,
        message=message,
        entity_type=entity_type,
        entity_id=entity_id,
    )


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


@router.delete("/users/{user_id}", dependencies=[Depends(validate_csrf)])
async def delete_user(user_id: str, admin: dict = Depends(require_admin)):
    """Permanently delete a user and all their associated data."""
    if user_id == admin["id"]:
        raise HTTPException(status_code=400, detail="Admin cannot delete their own account")

    try:
        # Verify user exists and is not an admin
        existing = supabase_admin.table("users").select("id, role").eq("id", user_id).single().execute()
        if not existing.data:
            raise HTTPException(status_code=404, detail="User not found")
        if existing.data.get("role") == "admin":
            raise HTTPException(status_code=400, detail="Admin accounts cannot be deleted")

        # Delete child data in dependency order
        report_ids_resp = supabase_admin.table("reports").select("id").eq("reporter_id", user_id).execute()
        report_ids = [r["id"] for r in (report_ids_resp.data or [])]

        if report_ids:
            supabase_admin.table("detections").delete().in_("report_id", report_ids).execute()
            supabase_admin.table("report_actions").delete().in_("report_id", report_ids).execute()
            supabase_admin.table("map_pins").delete().in_("report_id", report_ids).execute()
            supabase_admin.table("reports").delete().in_("id", report_ids).execute()

        for table in ("cleanup_tasks", "notifications", "analytics", "feedback", "admin_logs"):
            try:
                col = "created_by" if table == "cleanup_tasks" else "user_id" if table in ("notifications", "analytics", "feedback") else "admin_id"
                supabase_admin.table(table).delete().eq(col, user_id).execute()
            except Exception:
                pass

        supabase_admin.table("users").delete().eq("id", user_id).execute()

        try:
            supabase_admin.auth.admin.delete_user(user_id)
        except Exception as e:
            logger.warning(f"Could not delete auth user {user_id}: {e}")

        _log_action(admin["id"], "delete_user", user_id)
        return {"deleted": True, "user_id": user_id}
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
            "id, reporter_id, image_url, video_url, media_type, latitude, longitude, address, city, state, "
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
            is_video = r.get("media_type") == "video"
            reports.append({
                **r,
                "media_url": r.get("video_url") if is_video else r.get("image_url"),
                "thumbnail_url": r.get("image_url"),  # image_url stores the thumbnail even for videos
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
        # Fetch reporter_id + fields needed for analytics and map pin
        report_resp = (
            supabase_admin.table("reports")
            .select("reporter_id, estimated_waste_kg, address, city, latitude, longitude, severity, image_url, source_type")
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

        # For user-submitted reports, create map pin on approval (not at submission time)
        lat = report_resp.data.get("latitude")
        lng = report_resp.data.get("longitude")
        if lat and lng:
            try:
                # Check if map pin already exists for this report
                pin_check = supabase_admin.table("map_pins").select("id").eq("report_id", report_id).execute()
                if not pin_check.data:
                    # Derive primary_class + total_objects from detections
                    det_resp = supabase_admin.table("detections").select("class_name").eq("report_id", report_id).execute()
                    det_rows = det_resp.data or []
                    total_objects = len(det_rows)
                    if det_rows:
                        classes = [d["class_name"] for d in det_rows]
                        primary_class = max(set(classes), key=classes.count)
                    else:
                        primary_class = None
                    supabase_admin.table("map_pins").insert({
                        "report_id": report_id,
                        "latitude": lat,
                        "longitude": lng,
                        "severity": report_resp.data.get("severity", "medium"),
                        "primary_class": primary_class,
                        "thumbnail_url": report_resp.data.get("image_url"),
                        "total_objects": total_objects,
                    }).execute()
            except Exception as pin_err:
                # Non-fatal — report is still approved
                pass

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


@router.get("/cleanup/{task_id}")
async def admin_get_cleanup(task_id: str, admin: dict = Depends(require_admin)):
    """Fetch a single cleanup task by ID."""
    try:
        resp = (
            supabase_admin.table("cleanup_tasks")
            .select(
                "id, title, description, location_name, address, latitude, longitude, "
                "priority, status, created_by, submitted_by, confirmed_by, "
                "proof_photo_url, proof_photo_urls, garbage_photo_urls, "
                "submitted_at, confirmed_at, completed_at, created_at, rejected_reason, notes"
            )
            .eq("id", task_id)
            .single()
            .execute()
        )
        if not resp.data:
            raise HTTPException(status_code=404, detail="Task not found")
        return resp.data
    except HTTPException:
        raise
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

LOG_FETCH_CAP = 2000  # max rows pulled from each source table per request

@router.get("/logs")
async def get_logs(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    action_filter: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    admin: dict = Depends(require_admin),
):
    """
    Comprehensive audit log — combines admin_logs, report events, user signups,
    and cleanup events. Enriches every entry with actor name/email and full
    target context so the UI can display meaningful information.
    """
    try:
        all_logs: List[dict] = []

        def safe_fetch(label: str, query_fn):
            """Run a Supabase query; log and return [] on any error."""
            try:
                return query_fn()
            except Exception as exc:
                logger.warning(f"get_logs: skipping {label} source — {exc}")
                return []

        # ── 1. Admin action logs ─────────────────────────────────────────────
        for row in safe_fetch("admin_logs", lambda: (
            supabase_admin.table("admin_logs")
            .select("*")
            .order("created_at", desc=True)
            .limit(LOG_FETCH_CAP)
            .execute()
        ).data or []):
            all_logs.append({
                "id": row["id"],
                "source": "admin_action",
                "actor_id": row.get("admin_id") or "",
                "action": row.get("action") or "unknown",
                "target_id": row.get("target_id"),
                "created_at": row.get("created_at"),
                "metadata": {},
            })

        # ── 2. Report submissions ────────────────────────────────────────────
        for r in safe_fetch("reports", lambda: (
            supabase_admin.table("reports")
            .select("id, reporter_id, address, city, state, severity, status, created_at")
            .order("created_at", desc=True)
            .limit(LOG_FETCH_CAP)
            .execute()
        ).data or []):
            location = r.get("city") or r.get("address") or "unknown location"
            if r.get("state"):
                location = f"{location}, {r['state']}"
            all_logs.append({
                "id": f"report_create_{r['id']}",
                "source": "report_event",
                "actor_id": r.get("reporter_id") or "",
                "action": "submitted_report",
                "target_id": r["id"],
                "created_at": r.get("created_at"),
                "metadata": {
                    "location": location,
                    "severity": r.get("severity"),
                    "status": r.get("status"),
                },
            })

        # ── 3. User sign-ups ─────────────────────────────────────────────────
        for u in safe_fetch("users", lambda: (
            supabase_admin.table("users")
            .select("id, full_name, email, role, created_at")
            .order("created_at", desc=True)
            .limit(LOG_FETCH_CAP)
            .execute()
        ).data or []):
            role = u.get("role") or "user"
            all_logs.append({
                "id": f"user_signup_{u['id']}",
                "source": "user_event",
                "actor_id": u["id"],
                "action": f"{role}_signup",
                "target_id": u["id"],
                "created_at": u.get("created_at"),
                "metadata": {
                    "role": role,
                    "full_name": u.get("full_name"),
                    "email": u.get("email"),
                },
            })

        # ── 4. Cleanup task events ───────────────────────────────────────────
        for c in safe_fetch("cleanup_tasks", lambda: (
            supabase_admin.table("cleanup_tasks")
            .select("id, created_by, assigned_to, status, priority, created_at, completed_at, confirmed_at, submitted_at")
            .order("created_at", desc=True)
            .limit(LOG_FETCH_CAP)
            .execute()
        ).data or []):
            all_logs.append({
                "id": f"cleanup_create_{c['id']}",
                "source": "cleanup_event",
                "actor_id": c.get("created_by") or "",
                "action": "created_cleanup_task",
                "target_id": c["id"],
                "created_at": c.get("created_at"),
                "metadata": {"priority": c.get("priority"), "status": c.get("status")},
            })
            if c.get("submitted_at"):
                all_logs.append({
                    "id": f"cleanup_submit_{c['id']}",
                    "source": "cleanup_event",
                    "actor_id": c.get("assigned_to") or "",
                    "action": "submitted_cleanup_proof",
                    "target_id": c["id"],
                    "created_at": c["submitted_at"],
                    "metadata": {"priority": c.get("priority")},
                })
            if c.get("completed_at"):
                all_logs.append({
                    "id": f"cleanup_done_{c['id']}",
                    "source": "cleanup_event",
                    "actor_id": c.get("assigned_to") or c.get("created_by") or "",
                    "action": "completed_cleanup_task",
                    "target_id": c["id"],
                    "created_at": c["completed_at"],
                    "metadata": {"priority": c.get("priority")},
                })
            if c.get("confirmed_at"):
                all_logs.append({
                    "id": f"cleanup_confirm_{c['id']}",
                    "source": "cleanup_event",
                    "actor_id": c.get("created_by") or "",
                    "action": "confirmed_cleanup_task",
                    "target_id": c["id"],
                    "created_at": c["confirmed_at"],
                    "metadata": {"priority": c.get("priority")},
                })

        # ── 5. Feedback submissions ──────────────────────────────────────────
        for f in safe_fetch("feedback", lambda: (
            supabase_admin.table("feedback")
            .select("id, user_id, report_id, is_correct, corrected_label, admin_reviewed, created_at")
            .order("created_at", desc=True)
            .limit(LOG_FETCH_CAP)
            .execute()
        ).data or []):
            all_logs.append({
                "id": f"feedback_{f['id']}",
                "source": "feedback_event",
                "actor_id": f.get("user_id") or "",
                "action": "submitted_feedback",
                "target_id": f.get("report_id"),
                "created_at": f.get("created_at"),
                "metadata": {
                    "is_correct": f.get("is_correct"),
                    "corrected_label": f.get("corrected_label"),
                    "admin_reviewed": f.get("admin_reviewed"),
                },
            })

        # ── Filter & sort ────────────────────────────────────────────────────
        all_logs = [lg for lg in all_logs if lg.get("created_at")]
        if action_filter:
            all_logs = [lg for lg in all_logs if action_filter.lower() in lg["action"].lower()]
        all_logs.sort(key=lambda x: x["created_at"], reverse=True)
        total_count = len(all_logs)

        if search:
            s = search.lower()
            all_logs = [
                lg for lg in all_logs
                if s in lg["action"].lower()
                or s in (lg.get("target_id") or "").lower()
                or s in (lg.get("actor_id") or "").lower()
                or s in str(lg.get("metadata", {})).lower()
            ]

        sliced = all_logs[offset: offset + limit]

        # ── Enrich: resolve actor names ──────────────────────────────────────
        actor_ids = {lg["actor_id"] for lg in sliced if lg.get("actor_id")}
        actors_by_id: dict = {}
        if actor_ids:
            ur = (
                supabase_admin.table("users")
                .select("id, full_name, email, role, avatar_url")
                .in_("id", list(actor_ids))
                .execute()
            )
            actors_by_id = {u["id"]: u for u in (ur.data or []) if u.get("id")}

        # ── Enrich: resolve target context for admin_action logs ─────────────
        # Group target_ids by likely type based on action
        report_target_ids: set = set()
        user_target_ids: set = set()
        cleanup_target_ids: set = set()
        feedback_target_ids: set = set()

        for lg in sliced:
            if lg["source"] != "admin_action" or not lg.get("target_id"):
                continue
            action = lg["action"].lower()
            if any(k in action for k in ("report", "flag", "approve", "reject", "delete_report")):
                report_target_ids.add(lg["target_id"])
            elif any(k in action for k in ("user", "suspend", "verify", "role")):
                user_target_ids.add(lg["target_id"])
            elif "cleanup" in action:
                cleanup_target_ids.add(lg["target_id"])
            elif "feedback" in action:
                feedback_target_ids.add(lg["target_id"])
            else:
                # Try reports first as most common target
                report_target_ids.add(lg["target_id"])

        targets_reports: dict = {}
        if report_target_ids:
            rr = (
                supabase_admin.table("reports")
                .select("id, address, city, state, severity, status")
                .in_("id", list(report_target_ids))
                .execute()
            )
            targets_reports = {r["id"]: r for r in (rr.data or []) if r.get("id")}

        targets_users: dict = {}
        if user_target_ids:
            uur = (
                supabase_admin.table("users")
                .select("id, full_name, email, role")
                .in_("id", list(user_target_ids))
                .execute()
            )
            targets_users = {u["id"]: u for u in (uur.data or []) if u.get("id")}

        targets_cleanup: dict = {}
        if cleanup_target_ids:
            cr = (
                supabase_admin.table("cleanup_tasks")
                .select("id, status, priority, title, location_name, address")
                .in_("id", list(cleanup_target_ids))
                .execute()
            )
            targets_cleanup = {c["id"]: c for c in (cr.data or []) if c.get("id")}

        # ── Build final enriched response ────────────────────────────────────
        enriched = []
        for lg in sliced:
            actor = actors_by_id.get(lg.get("actor_id") or "")
            target_ctx = None
            if lg["source"] == "admin_action" and lg.get("target_id"):
                tid = lg["target_id"]
                target_ctx = (
                    targets_reports.get(tid)
                    or targets_users.get(tid)
                    or targets_cleanup.get(tid)
                )
            enriched.append({
                **lg,
                "actor": actor,
                "target_context": target_ctx,
            })

        return {"logs": enriched, "count": total_count}
    except Exception as e:
        logger.error(f"get_logs error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ── Feedback ─────────────────────────────────────────────────────────────────

@router.get("/feedback")
async def admin_list_feedback(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    min_rating: Optional[int] = Query(default=None, ge=1, le=5),
    admin: dict = Depends(require_admin),
):
    """List report-level detection ratings submitted with reporter reports, with aggregate stats."""
    try:
        # ── 1. Aggregate stats across ALL rated reports (no pagination) ──────
        all_ratings_resp = (
            supabase_admin
            .table("reports")
            .select("detection_rating, detection_feedback")
            .gte("detection_rating", 1)
            .execute()
        )
        all_rows = all_ratings_resp.data or []

        total_rated = len(all_rows)
        ratings_list = [r["detection_rating"] for r in all_rows if r.get("detection_rating")]
        avg_rating = round(sum(ratings_list) / len(ratings_list), 2) if ratings_list else 0.0
        total_with_comment = sum(1 for r in all_rows if r.get("detection_feedback") and str(r["detection_feedback"]).strip())
        distribution = {str(i): sum(1 for x in ratings_list if x == i) for i in range(1, 6)}

        # ── 2. Paginated list (filtered by min_rating if set) ────────────────
        q = (
            supabase_admin
            .table("reports")
            .select(
                "id, reporter_id, detection_rating, detection_feedback, created_at, "
                "status, severity, city, address",
                count="exact",
            )
            .gte("detection_rating", 1)
            .order("created_at", desc=True)
        )
        if min_rating is not None:
            q = q.eq("detection_rating", min_rating)
        resp = q.range(offset, offset + limit - 1).execute()
        rows = resp.data or []

        user_ids = {row["reporter_id"] for row in rows if row.get("reporter_id")}
        users_by_id = {}
        if user_ids:
            users_resp = (
                supabase_admin
                .table("users")
                .select("id, full_name, email, role, avatar_url")
                .in_("id", list(user_ids))
                .execute()
            )
            users_by_id = {u["id"]: u for u in (users_resp.data or []) if u.get("id")}

        enriched = []
        for row in rows:
            enriched.append({
                "id": row.get("id"),
                "report_id": row.get("id"),
                "user_id": row.get("reporter_id"),
                "rating": row.get("detection_rating"),
                "comment": row.get("detection_feedback"),
                "created_at": row.get("created_at"),
                "user_profile": users_by_id.get(row.get("reporter_id")),
                "report_summary": {
                    "id": row.get("id"),
                    "status": row.get("status"),
                    "severity": row.get("severity"),
                    "city": row.get("city"),
                    "address": row.get("address"),
                    "created_at": row.get("created_at"),
                },
            })

        return {
            "feedback": enriched,
            "count": resp.count or len(enriched),
            "stats": {
                "total_rated": total_rated,
                "avg_rating": avg_rating,
                "total_with_comment": total_with_comment,
                "distribution": distribution,
            },
        }
    except Exception as e:
        logger.error(f"admin_list_feedback error: {e}")
        msg = str(e).lower()
        if "detection_rating" in msg and ("column" in msg or "does not exist" in msg):
            raise HTTPException(status_code=500, detail="reports.detection_rating is missing. Run latest database migrations.")
        raise HTTPException(status_code=500, detail="Failed to fetch report feedback")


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
