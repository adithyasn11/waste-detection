from fastapi import APIRouter, HTTPException, Depends, Query, UploadFile, File
from app.supabase_client import supabase_admin
from app.middleware.auth import get_current_user, validate_csrf, require_role
from pydantic import BaseModel, Field
from datetime import datetime, timezone
from typing import Optional
import logging
import tempfile
import os
import uuid

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/campaigns", tags=["Campaigns"])


# ── Helpers ───────────────────────────────────────────────────────────────────

def _sync_status():
    """Auto-activate / complete campaigns based on current time.
    NOTE: pending_approval campaigns are NOT touched — they must be explicitly approved.
    """
    try:
        now = datetime.now(timezone.utc).isoformat()
        supabase_admin.table("cleanup_campaigns").update({"status": "active"}).eq("status", "upcoming").lte("starts_at", now).gt("ends_at", now).execute()
        supabase_admin.table("cleanup_campaigns").update({"status": "completed"}).eq("status", "active").lt("ends_at", now).execute()
    except Exception as e:
        logger.warning(f"_sync_status error: {e}")


def _enrich(campaign: dict, user_id: Optional[str] = None) -> dict:
    """Add participant_count and is_joined to a campaign dict."""
    cid = campaign["id"]
    try:
        p = supabase_admin.table("campaign_participants").select("user_id", count="exact").eq("campaign_id", cid).execute()
        campaign["participant_count"] = p.count or 0
        if user_id:
            campaign["is_joined"] = any(r["user_id"] == user_id for r in (p.data or []))
            campaign["is_owner"] = campaign.get("created_by") == user_id
        else:
            campaign["is_joined"] = False
            campaign["is_owner"] = False
    except Exception:
        campaign["participant_count"] = 0
        campaign["is_joined"] = False
        campaign["is_owner"] = False
    return campaign


# ── Schemas ───────────────────────────────────────────────────────────────────

class CampaignCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = None
    banner_url: Optional[str] = None
    area_name: Optional[str] = None
    starts_at: datetime
    ends_at: datetime
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    address: Optional[str] = None
    location_photo_urls: Optional[list[str]] = None


class CampaignUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = None
    banner_url: Optional[str] = None
    area_name: Optional[str] = None
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    address: Optional[str] = None
    location_photo_urls: Optional[list[str]] = None


class RejectBody(BaseModel):
    reason: Optional[str] = None


# ── Location photo upload ─────────────────────────────────────────────────────

@router.post("/upload-location-photos", dependencies=[Depends(validate_csrf)])
async def upload_campaign_location_photos(
    files: list[UploadFile] = File(...),
    reporter=Depends(require_role("reporter", "admin")),
):
    """Upload up to 5 location/site photos for a campaign. Returns S3 URLs."""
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
        key = f"campaign-locations/{uuid.uuid4()}.{suffix}"
        with tempfile.NamedTemporaryFile(delete=False, suffix=f".{suffix}") as tmp:
            tmp.write(await f.read())
            tmp_path = tmp.name
        try:
            url = upload_file(tmp_path, key, f.content_type)
            urls.append(url)
        finally:
            os.unlink(tmp_path)
    return {"urls": urls}


# ── Public / browse endpoints ─────────────────────────────────────────────────

@router.get("")
async def list_campaigns(
    status: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user=Depends(get_current_user),
):
    """List campaigns visible to the caller.
    - Admins see all non-cancelled campaigns (including pending_approval).
    - Regular users/reporters only see upcoming, active, completed campaigns.
    - pending_approval campaigns are hidden from non-admin users.
    """
    _sync_status()
    try:
        # Check if the caller is admin
        user_info = supabase_admin.table("users").select("role").eq("id", user.id).single().execute()
        is_admin = user_info.data.get("role") == "admin" if user_info.data else False

        q = (
            supabase_admin
            .table("cleanup_campaigns")
            .select("*")
            .order("starts_at", desc=False)
            .range(offset, offset + limit - 1)
        )
        if status:
            q = q.eq("status", status)
        elif is_admin:
            # Admins see everything except cancelled
            q = q.neq("status", "cancelled")
        else:
            # Regular users/reporters only see approved campaigns
            q = q.in_("status", ["upcoming", "active", "completed"])

        resp = q.execute()
        campaigns = [_enrich(c, user.id) for c in (resp.data or [])]
        return {"campaigns": campaigns, "count": len(campaigns)}
    except Exception as e:
        logger.error(f"list_campaigns error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch campaigns")


@router.get("/mine")
async def my_campaigns(user=Depends(get_current_user)):
    """Campaigns created by the current user — includes pending_approval so reporters can see their own pending campaigns."""
    _sync_status()
    try:
        resp = (
            supabase_admin
            .table("cleanup_campaigns")
            .select("*")
            .eq("created_by", user.id)
            .order("created_at", desc=True)
            .execute()
        )
        campaigns = [_enrich(c, user.id) for c in (resp.data or [])]
        return {"campaigns": campaigns, "count": len(campaigns)}
    except Exception as e:
        logger.error(f"my_campaigns error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch your campaigns")


@router.get("/{campaign_id}")
async def get_campaign(campaign_id: str, user=Depends(get_current_user)):
    """Get a single campaign with participant count."""
    _sync_status()
    try:
        resp = (
            supabase_admin
            .table("cleanup_campaigns")
            .select("*")
            .eq("id", campaign_id)
            .single()
            .execute()
        )
        if not resp.data:
            raise HTTPException(status_code=404, detail="Campaign not found")
        return _enrich(resp.data, user.id)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"get_campaign error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch campaign")


@router.get("/{campaign_id}/leaderboard")
async def get_leaderboard(campaign_id: str, limit: int = Query(default=10, ge=1, le=50)):
    """Top participants ranked by reports submitted."""
    try:
        resp = (
            supabase_admin
            .table("campaign_participants")
            .select("user_id, reports_submitted, joined_at, users(full_name, avatar_url)")
            .eq("campaign_id", campaign_id)
            .order("reports_submitted", desc=True)
            .limit(limit)
            .execute()
        )
        return {"leaderboard": resp.data or []}
    except Exception as e:
        logger.error(f"get_leaderboard error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch leaderboard")


# ── Join / Leave ──────────────────────────────────────────────────────────────

@router.post("/{campaign_id}/join", dependencies=[Depends(validate_csrf)])
async def join_campaign(campaign_id: str, user=Depends(get_current_user)):
    """Join a campaign (any authenticated user)."""
    _sync_status()
    try:
        camp = supabase_admin.table("cleanup_campaigns").select("id, status, created_by").eq("id", campaign_id).single().execute()
        if not camp.data:
            raise HTTPException(status_code=404, detail="Campaign not found")
        if camp.data["status"] in ("completed", "cancelled", "pending_approval"):
            raise HTTPException(status_code=400, detail="Campaign is no longer open for joining")
        if camp.data["created_by"] == user.id:
            raise HTTPException(status_code=400, detail="You cannot join your own campaign")

        existing = supabase_admin.table("campaign_participants").select("id").eq("campaign_id", campaign_id).eq("user_id", user.id).execute()
        if existing.data:
            raise HTTPException(status_code=409, detail="Already joined this campaign")

        ins = supabase_admin.table("campaign_participants").insert({"campaign_id": campaign_id, "user_id": user.id}).execute()

        # Bump counter
        cur = supabase_admin.table("cleanup_campaigns").select("total_participants").eq("id", campaign_id).single().execute()
        if cur.data:
            supabase_admin.table("cleanup_campaigns").update(
                {"total_participants": (cur.data.get("total_participants") or 0) + 1}
            ).eq("id", campaign_id).execute()

        return {"status": "ok", "participant": ins.data[0] if ins.data else {}}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"join_campaign error: {e}")
        raise HTTPException(status_code=500, detail="Failed to join campaign")


@router.delete("/{campaign_id}/leave", dependencies=[Depends(validate_csrf)])
async def leave_campaign(campaign_id: str, user=Depends(get_current_user)):
    """Leave a campaign (only before it goes active)."""
    try:
        camp = supabase_admin.table("cleanup_campaigns").select("id, status").eq("id", campaign_id).single().execute()
        if not camp.data:
            raise HTTPException(status_code=404, detail="Campaign not found")
        if camp.data["status"] == "active":
            raise HTTPException(status_code=400, detail="Cannot leave an active campaign")

        del_resp = supabase_admin.table("campaign_participants").delete().eq("campaign_id", campaign_id).eq("user_id", user.id).execute()
        if not del_resp.data:
            raise HTTPException(status_code=404, detail="You are not a participant")

        cur = supabase_admin.table("cleanup_campaigns").select("total_participants").eq("id", campaign_id).single().execute()
        if cur.data:
            supabase_admin.table("cleanup_campaigns").update(
                {"total_participants": max(0, (cur.data.get("total_participants") or 1) - 1)}
            ).eq("id", campaign_id).execute()

        return {"status": "ok"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"leave_campaign error: {e}")
        raise HTTPException(status_code=500, detail="Failed to leave campaign")


# ── Reporter: create & manage own campaigns ───────────────────────────────────

@router.post("", dependencies=[Depends(validate_csrf)])
async def create_campaign(body: CampaignCreate, user=Depends(require_role("reporter", "admin"))):
    """Reporters and admins can create campaigns.
    New campaigns always start as pending_approval and must be approved by an admin
    before they become visible to other users.
    """
    if body.ends_at <= body.starts_at:
        raise HTTPException(status_code=400, detail="ends_at must be after starts_at")
    try:
        from app.services import geocode_service
        address = body.address
        if not address and body.latitude is not None and body.longitude is not None:
            address = await geocode_service.reverse_geocode(body.latitude, body.longitude)

        resp = supabase_admin.table("cleanup_campaigns").insert({
            "created_by": user["id"],
            "name": body.name,
            "description": body.description,
            "banner_url": body.banner_url,
            "area_name": body.area_name,
            "starts_at": body.starts_at.isoformat(),
            "ends_at": body.ends_at.isoformat(),
            "status": "pending_approval",
            "latitude": body.latitude,
            "longitude": body.longitude,
            "address": address,
            "location_photo_urls": body.location_photo_urls or [],
        }).execute()
        return {"status": "ok", "campaign": resp.data[0] if resp.data else {}}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"create_campaign error: {e}")
        raise HTTPException(status_code=500, detail="Failed to create campaign")


@router.put("/{campaign_id}", dependencies=[Depends(validate_csrf)])
async def update_campaign(campaign_id: str, body: CampaignUpdate, user=Depends(get_current_user)):
    """Reporter can edit their own campaigns; admin can edit any."""
    camp = supabase_admin.table("cleanup_campaigns").select("id, created_by, status").eq("id", campaign_id).single().execute()
    if not camp.data:
        raise HTTPException(status_code=404, detail="Campaign not found")

    user_info = supabase_admin.table("users").select("role").eq("id", user.id).single().execute()
    role = user_info.data.get("role", "user") if user_info.data else "user"

    if camp.data["created_by"] != user.id and role != "admin":
        raise HTTPException(status_code=403, detail="You can only edit your own campaigns")
    if camp.data["status"] == "completed":
        raise HTTPException(status_code=400, detail="Cannot edit a completed campaign")

    # Use exclude_unset=False but filter None — except location_photo_urls which can be an empty list
    raw = body.model_dump()
    updates = {}
    for k, v in raw.items():
        if k == "location_photo_urls":
            if v is not None:
                updates[k] = v
        elif v is not None:
            updates[k] = v
    if not updates:
        raise HTTPException(status_code=400, detail="Nothing to update")
    if "starts_at" in updates:
        updates["starts_at"] = updates["starts_at"].isoformat()
    if "ends_at" in updates:
        updates["ends_at"] = updates["ends_at"].isoformat()

    try:
        resp = supabase_admin.table("cleanup_campaigns").update(updates).eq("id", campaign_id).execute()
        return {"status": "ok", "campaign": resp.data[0] if resp.data else {}}
    except Exception as e:
        logger.error(f"update_campaign error: {e}")
        raise HTTPException(status_code=500, detail="Failed to update campaign")


@router.put("/{campaign_id}/close", dependencies=[Depends(validate_csrf)])
async def close_campaign(campaign_id: str, user=Depends(get_current_user)):
    """Reporter closes their own campaign; admin can close any."""
    camp = supabase_admin.table("cleanup_campaigns").select("id, created_by, status").eq("id", campaign_id).single().execute()
    if not camp.data:
        raise HTTPException(status_code=404, detail="Campaign not found")

    user_info = supabase_admin.table("users").select("role").eq("id", user.id).single().execute()
    role = user_info.data.get("role", "user") if user_info.data else "user"

    if camp.data["created_by"] != user.id and role != "admin":
        raise HTTPException(status_code=403, detail="You can only close your own campaigns")

    try:
        p_resp = supabase_admin.table("campaign_participants").select("id, reports_submitted", count="exact").eq("campaign_id", campaign_id).execute()
        total_participants = p_resp.count or 0
        total_reports = sum(r.get("reports_submitted", 0) for r in (p_resp.data or []))

        resp = supabase_admin.table("cleanup_campaigns").update({
            "status": "completed",
            "total_participants": total_participants,
            "total_reports": total_reports,
        }).eq("id", campaign_id).execute()
        return {"status": "ok", "campaign": resp.data[0] if resp.data else {}}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"close_campaign error: {e}")
        raise HTTPException(status_code=500, detail="Failed to close campaign")


# ── Admin only ────────────────────────────────────────────────────────────────

@router.put("/{campaign_id}/approve", dependencies=[Depends(validate_csrf)])
async def approve_campaign(campaign_id: str, user=Depends(require_role("admin"))):
    """Admin approves a pending campaign — sets it to upcoming or active based on dates."""
    camp = supabase_admin.table("cleanup_campaigns").select("*").eq("id", campaign_id).single().execute()
    if not camp.data:
        raise HTTPException(status_code=404, detail="Campaign not found")
    if camp.data["status"] != "pending_approval":
        raise HTTPException(status_code=400, detail="Campaign is not pending approval")

    now = datetime.now(timezone.utc)
    starts = datetime.fromisoformat(camp.data["starts_at"].replace("Z", "+00:00"))
    ends = datetime.fromisoformat(camp.data["ends_at"].replace("Z", "+00:00"))
    new_status = "active" if starts <= now <= ends else ("completed" if now > ends else "upcoming")

    resp = supabase_admin.table("cleanup_campaigns").update({
        "status": new_status,
        "approved_by": user["id"],
        "approved_at": now.isoformat(),
        "rejection_reason": None,
    }).eq("id", campaign_id).execute()
    return {"status": "ok", "campaign": resp.data[0] if resp.data else {}}


@router.put("/{campaign_id}/reject", dependencies=[Depends(validate_csrf)])
async def reject_campaign(campaign_id: str, body: RejectBody, user=Depends(require_role("admin"))):
    """Admin rejects a pending campaign — sets it to cancelled with a reason."""
    camp = supabase_admin.table("cleanup_campaigns").select("id, status").eq("id", campaign_id).single().execute()
    if not camp.data:
        raise HTTPException(status_code=404, detail="Campaign not found")
    if camp.data["status"] != "pending_approval":
        raise HTTPException(status_code=400, detail="Campaign is not pending approval")

    resp = supabase_admin.table("cleanup_campaigns").update({
        "status": "cancelled",
        "rejection_reason": body.reason or "",
    }).eq("id", campaign_id).execute()
    return {"status": "ok", "campaign": resp.data[0] if resp.data else {}}


@router.delete("/{campaign_id}", dependencies=[Depends(validate_csrf)])
async def delete_campaign(campaign_id: str, user=Depends(require_role("admin"))):
    """Admin only: hard-delete (cancel) any campaign."""
    try:
        resp = supabase_admin.table("cleanup_campaigns").update({"status": "cancelled"}).eq("id", campaign_id).execute()
        if not resp.data:
            raise HTTPException(status_code=404, detail="Campaign not found")
        return {"status": "ok"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"delete_campaign error: {e}")
        raise HTTPException(status_code=500, detail="Failed to cancel campaign")


@router.get("/{campaign_id}/participants")
async def list_participants(campaign_id: str, user=Depends(get_current_user)):
    """Campaign owner or admin can see full participant list."""
    camp = supabase_admin.table("cleanup_campaigns").select("created_by").eq("id", campaign_id).single().execute()
    if not camp.data:
        raise HTTPException(status_code=404, detail="Campaign not found")

    user_info = supabase_admin.table("users").select("role").eq("id", user.id).single().execute()
    role = user_info.data.get("role", "user") if user_info.data else "user"

    if camp.data["created_by"] != user.id and role != "admin":
        raise HTTPException(status_code=403, detail="Access denied")

    try:
        resp = (
            supabase_admin
            .table("campaign_participants")
            .select("id, user_id, joined_at, reports_submitted, users(full_name, email, avatar_url)")
            .eq("campaign_id", campaign_id)
            .order("joined_at", desc=False)
            .execute()
        )
        return {"participants": resp.data or [], "count": len(resp.data or [])}
    except Exception as e:
        logger.error(f"list_participants error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch participants")


# ── Admin: list all campaigns ─────────────────────────────────────────────────

@router.get("/admin/all")
async def admin_list_all(
    status: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user=Depends(require_role("admin")),
):
    """Admin: list every campaign including cancelled and pending_approval."""
    _sync_status()
    try:
        q = supabase_admin.table("cleanup_campaigns").select("*").order("created_at", desc=True).range(offset, offset + limit - 1)
        if status:
            q = q.eq("status", status)
        resp = q.execute()
        campaigns = [_enrich(c) for c in (resp.data or [])]
        return {"campaigns": campaigns, "count": len(campaigns)}
    except Exception as e:
        logger.error(f"admin_list_all error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch campaigns")
