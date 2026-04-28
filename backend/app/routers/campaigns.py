from fastapi import APIRouter, HTTPException, Depends, Query, UploadFile, File
from app.supabase_client import supabase_admin
from app.middleware.auth import get_current_user, validate_csrf, require_role
from pydantic import BaseModel, Field
from datetime import datetime, timezone, timedelta
from typing import Optional, Any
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
        # Campaigns that expired while still 'upcoming' (never polled during active window)
        supabase_admin.table("cleanup_campaigns").update({"status": "completed"}).eq("status", "upcoming").lte("ends_at", now).execute()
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

    if not _clean_text(campaign.get("area_name")):
        derived_area = _derive_area_name(
            campaign.get("area_name"),
            campaign.get("address"),
            campaign.get("latitude"),
            campaign.get("longitude"),
        )
        if derived_area:
            campaign["area_name"] = derived_area
    return campaign


def _safe_int(value: Any) -> int:
    try:
        return int(float(value or 0))
    except (TypeError, ValueError):
        return 0


def _safe_float(value: Any) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def _clean_text(value: Any) -> str:
    text = str(value or "").strip()
    if not text:
        return ""
    if text.lower() in {"none", "null", "unknown", "n/a", "na"}:
        return ""
    return text


def _derive_area_name(
    area_name: Any,
    address: Any,
    latitude: Any = None,
    longitude: Any = None,
    *,
    include_coordinates_fallback: bool = True,
) -> str:
    direct = _clean_text(area_name)
    if direct:
        return direct

    addr = _clean_text(address)
    if addr:
        parts = [_clean_text(p) for p in addr.split(",")]
        parts = [p for p in parts if p]
        if parts:
            street_markers = (
                " road", " rd", " street", " st", " avenue", " ave",
                " lane", " ln", " drive", " dr", " highway", " hwy",
            )
            first = parts[0]
            first_l = f" {first.lower()} "
            if len(parts) > 1 and any(m in first_l for m in street_markers):
                return parts[1][:80]
            if first.lower().startswith("lat ") and len(parts) > 1:
                return parts[1][:80]
            return first[:80]

    if include_coordinates_fallback and latitude is not None and longitude is not None:
        try:
            return f"{float(latitude):.5f}, {float(longitude):.5f}"
        except (TypeError, ValueError):
            return ""

    return ""


def _parse_dt(value: Any) -> Optional[datetime]:
    text = _clean_text(value)
    if not text:
        return None
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        return None


def _in_campaign_window(value: Any, start: Optional[datetime], end: Optional[datetime], buffer_hours: int = 24) -> bool:
    dt = _parse_dt(value)
    if not dt:
        return False
    if not start or not end:
        return True
    buffer = timedelta(hours=buffer_hours)
    return (start - buffer) <= dt <= (end + buffer)


def _matches_campaign_location(campaign: dict, row: dict) -> bool:
    c_lat = campaign.get("latitude")
    c_lng = campaign.get("longitude")
    r_lat = row.get("latitude")
    r_lng = row.get("longitude")

    if c_lat is not None and c_lng is not None and r_lat is not None and r_lng is not None:
        try:
            return abs(float(c_lat) - float(r_lat)) <= 0.12 and abs(float(c_lng) - float(r_lng)) <= 0.12
        except (TypeError, ValueError):
            pass

    c_area = _derive_area_name(
        campaign.get("area_name"),
        campaign.get("address"),
        include_coordinates_fallback=False,
    ).lower()
    r_area = _derive_area_name(
        None,
        row.get("address"),
        include_coordinates_fallback=False,
    ).lower()

    if c_area and r_area:
        return c_area in r_area or r_area in c_area
    return True


def _fetch_user_profiles(user_ids: list[str]) -> dict[str, dict]:
    ids = [uid for uid in user_ids if uid]
    if not ids:
        return {}
    try:
        resp = (
            supabase_admin
            .table("users")
            .select(
                "id, full_name, email, avatar_url, role, bio, location, organisation, "
                "phone, trust_tier, trust_points, reporter_verified, is_suspended, created_at"
            )
            .in_("id", list(set(ids)))
            .execute()
        )
        rows = resp.data or []
        return {r["id"]: r for r in rows if r.get("id")}
    except Exception as e:
        logger.warning(f"_fetch_user_profiles error: {e}")
        return {}


def _resolve_campaign_stats(
    campaign_id: str,
    campaign: dict,
    participants: list[dict],
) -> dict:
    participant_count_from_rows = len(participants)
    participant_reports_submitted = sum(_safe_int(p.get("reports_submitted")) for p in participants)

    participant_count = participant_count_from_rows or _safe_int(campaign.get("total_participants")) or _safe_int(campaign.get("participant_count"))
    total_reports = participant_reports_submitted
    reports_source = "participant_reports_submitted"
    reports_estimated_waste_kg = 0.0
    inferred_reports_waste_kg = 0.0

    campaign_start = _parse_dt(campaign.get("starts_at"))
    campaign_end = _parse_dt(campaign.get("ends_at"))
    team_user_ids = {p.get("user_id") for p in participants if p.get("user_id")}
    if campaign.get("created_by"):
        team_user_ids.add(campaign.get("created_by"))
    team_user_ids = {uid for uid in team_user_ids if uid}

    # Prefer report rows linked via campaign_id when available
    try:
        reports_resp = (
            supabase_admin
            .table("reports")
            .select("id, estimated_waste_kg, reporter_id, created_at, address, latitude, longitude", count="exact")
            .eq("campaign_id", campaign_id)
            .execute()
        )
        linked_reports = reports_resp.count or 0
        if linked_reports > 0:
            total_reports = linked_reports
            reports_source = "reports_campaign_id"
        reports_estimated_waste_kg = sum(
            _safe_float(r.get("estimated_waste_kg")) for r in (reports_resp.data or [])
        )
    except Exception:
        pass

    # Infer likely campaign cleanups by people + campaign window/location when direct links are absent
    inferred_cleanup_ids = set()
    cleanup_linked_report_ids = set()
    if team_user_ids:
        try:
            cleanup_rows = (
                supabase_admin
                .table("cleanup_tasks")
                .select(
                    "id, report_id, created_by, submitted_by, confirmed_by, "
                    "created_at, completed_at, address, latitude, longitude"
                )
                .execute()
            ).data or []
            for row in cleanup_rows:
                actor_match = (
                    row.get("created_by") in team_user_ids or
                    row.get("submitted_by") in team_user_ids or
                    row.get("confirmed_by") in team_user_ids
                )
                if not actor_match:
                    continue
                ts = row.get("completed_at") or row.get("created_at")
                if not _in_campaign_window(ts, campaign_start, campaign_end):
                    continue
                if not _matches_campaign_location(campaign, row):
                    continue
                task_id = row.get("id")
                if task_id:
                    inferred_cleanup_ids.add(task_id)
                report_id = row.get("report_id")
                if report_id:
                    cleanup_linked_report_ids.add(report_id)
        except Exception:
            pass

    if total_reports <= 0:
        total_reports = _safe_int(campaign.get("total_reports"))
        if total_reports > 0:
            reports_source = "campaign_totals"

    total_cleanups = 0
    cleanups_source = "campaign_totals"
    try:
        cleanups_resp = (
            supabase_admin
            .table("cleanup_tasks")
            .select("id", count="exact")
            .eq("campaign_id", campaign_id)
            .execute()
        )
        total_cleanups = cleanups_resp.count or 0
        if total_cleanups > 0:
            cleanups_source = "cleanup_tasks_campaign_id"
    except Exception:
        pass
    if total_cleanups <= 0:
        if inferred_cleanup_ids:
            total_cleanups = len(inferred_cleanup_ids)
            cleanups_source = "cleanup_tasks_people_window"
        else:
            total_cleanups = _safe_int(campaign.get("total_cleanups"))

    # Use cleanup-linked report IDs when present
    if total_reports <= 0 and cleanup_linked_report_ids:
        total_reports = len(cleanup_linked_report_ids)
        reports_source = "cleanup_report_links"
        try:
            linked_report_rows = (
                supabase_admin
                .table("reports")
                .select("id, estimated_waste_kg")
                .in_("id", list(cleanup_linked_report_ids))
                .execute()
            ).data or []
            inferred_reports_waste_kg += sum(_safe_float(r.get("estimated_waste_kg")) for r in linked_report_rows)
        except Exception:
            pass

    # Final report fallback: reports created by campaign team in campaign window/location
    if total_reports <= 0 and team_user_ids:
        inferred_report_ids = set()
        try:
            team_reports = (
                supabase_admin
                .table("reports")
                .select("id, reporter_id, created_at, estimated_waste_kg, address, latitude, longitude")
                .in_("reporter_id", list(team_user_ids))
                .execute()
            ).data or []
            for row in team_reports:
                if not _in_campaign_window(row.get("created_at"), campaign_start, campaign_end):
                    continue
                if not _matches_campaign_location(campaign, row):
                    continue
                report_id = row.get("id")
                if report_id:
                    inferred_report_ids.add(report_id)
                    inferred_reports_waste_kg += _safe_float(row.get("estimated_waste_kg"))
            if inferred_report_ids:
                total_reports = len(inferred_report_ids)
                reports_source = "reports_people_window"
        except Exception:
            pass

    impact_waste_kg = 0.0
    try:
        impact_resp = (
            supabase_admin
            .table("impact_log")
            .select("waste_kg")
            .eq("campaign_id", campaign_id)
            .execute()
        )
        impact_waste_kg = sum(_safe_float(r.get("waste_kg")) for r in (impact_resp.data or []))
    except Exception:
        pass

    if impact_waste_kg > 0:
        total_waste_kg = impact_waste_kg
        waste_source = "impact_log"
    elif reports_estimated_waste_kg > 0:
        total_waste_kg = reports_estimated_waste_kg
        waste_source = "reports_estimated_waste"
    elif inferred_reports_waste_kg > 0:
        total_waste_kg = inferred_reports_waste_kg
        waste_source = "inferred_report_estimates"
    else:
        total_waste_kg = _safe_float(campaign.get("total_waste_kg"))
        waste_source = "campaign_totals" if total_waste_kg > 0 else "none"

    return {
        "participant_count": participant_count,
        "total_reports": total_reports,
        "total_cleanups": total_cleanups,
        "total_waste_kg": round(total_waste_kg, 3),
        "data_sources": {
            "reports": reports_source,
            "cleanups": cleanups_source,
            "waste_kg": waste_source,
        },
    }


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
    """Get a single campaign with participant count and role-based visibility."""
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
        campaign = resp.data

        user_info = (
            supabase_admin
            .table("users")
            .select("role")
            .eq("id", user.id)
            .single()
            .execute()
        )
        role = user_info.data.get("role", "user") if user_info.data else "user"
        is_owner = campaign.get("created_by") == user.id
        is_visible_to_public = campaign.get("status") in {"upcoming", "active", "completed"}

        if role != "admin" and not is_owner and not is_visible_to_public:
            raise HTTPException(status_code=404, detail="Campaign not found")

        return _enrich(campaign, user.id)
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
    from app.services.notification_service import send_notification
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

    creator_id = camp.data.get("created_by")
    campaign_name = camp.data.get("name", "Your campaign")
    if creator_id:
        send_notification(
            user_id=creator_id,
            notif_type="campaign_approved",
            title="Campaign Approved ✅",
            message=f'Your campaign "{campaign_name}" has been approved and is now {new_status}.',
            entity_type="campaign",
            entity_id=campaign_id,
        )

    return {"status": "ok", "campaign": resp.data[0] if resp.data else {}}


@router.put("/{campaign_id}/reject", dependencies=[Depends(validate_csrf)])
async def reject_campaign(campaign_id: str, body: RejectBody, user=Depends(require_role("admin"))):
    """Admin rejects a pending campaign — sets it to cancelled with a reason."""
    from app.services.notification_service import send_notification
    camp = supabase_admin.table("cleanup_campaigns").select("id, status, name, created_by").eq("id", campaign_id).single().execute()
    if not camp.data:
        raise HTTPException(status_code=404, detail="Campaign not found")
    if camp.data["status"] != "pending_approval":
        raise HTTPException(status_code=400, detail="Campaign is not pending approval")

    resp = supabase_admin.table("cleanup_campaigns").update({
        "status": "cancelled",
        "rejection_reason": body.reason or "",
    }).eq("id", campaign_id).execute()

    creator_id = camp.data.get("created_by")
    campaign_name = camp.data.get("name", "Your campaign")
    if creator_id:
        reason_text = f" Reason: {body.reason}" if body.reason else ""
        send_notification(
            user_id=creator_id,
            notif_type="campaign_rejected",
            title="Campaign Rejected ❌",
            message=f'Your campaign "{campaign_name}" was not approved by an admin.{reason_text}',
            entity_type="campaign",
            entity_id=campaign_id,
        )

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


@router.get("/admin/{campaign_id}/detail")
async def admin_campaign_detail(campaign_id: str, user=Depends(require_role("admin"))):
    """Admin-only comprehensive campaign detail with people and source-backed stats."""
    _sync_status()
    try:
        camp_resp = (
            supabase_admin
            .table("cleanup_campaigns")
            .select("*")
            .eq("id", campaign_id)
            .single()
            .execute()
        )
        if not camp_resp.data:
            raise HTTPException(status_code=404, detail="Campaign not found")

        campaign = _enrich(camp_resp.data)

        participants_resp = (
            supabase_admin
            .table("campaign_participants")
            .select("id, user_id, joined_at, reports_submitted")
            .eq("campaign_id", campaign_id)
            .order("joined_at", desc=False)
            .execute()
        )
        participants = participants_resp.data or []

        profile_ids = [campaign.get("created_by"), campaign.get("approved_by")]
        profile_ids.extend(p.get("user_id") for p in participants if p.get("user_id"))
        profiles_by_id = _fetch_user_profiles([pid for pid in profile_ids if pid])

        participant_rows = []
        for p in participants:
            uid = p.get("user_id")
            participant_rows.append({
                "id": p.get("id"),
                "user_id": uid,
                "joined_at": p.get("joined_at"),
                "reports_submitted": _safe_int(p.get("reports_submitted")),
                "user": profiles_by_id.get(uid),
            })

        stats = _resolve_campaign_stats(campaign_id, campaign, participants)
        campaign["participant_count"] = stats["participant_count"]
        campaign["total_participants"] = stats["participant_count"]
        campaign["total_reports"] = stats["total_reports"]
        campaign["total_cleanups"] = stats["total_cleanups"]
        campaign["total_waste_kg"] = stats["total_waste_kg"]

        return {
            "campaign": campaign,
            "creator_profile": profiles_by_id.get(campaign.get("created_by")),
            "approved_by_profile": profiles_by_id.get(campaign.get("approved_by")),
            "participants": participant_rows,
            "data_sources": stats["data_sources"],
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"admin_campaign_detail error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch campaign detail")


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

        profile_ids: list[str] = []
        for c in campaigns:
            if c.get("created_by"):
                profile_ids.append(c["created_by"])
            if c.get("approved_by"):
                profile_ids.append(c["approved_by"])
        profiles_by_id = _fetch_user_profiles(profile_ids)

        for c in campaigns:
            c["creator_profile"] = profiles_by_id.get(c.get("created_by"))
            c["approved_by_profile"] = profiles_by_id.get(c.get("approved_by"))

        return {"campaigns": campaigns, "count": len(campaigns)}
    except Exception as e:
        logger.error(f"admin_list_all error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch campaigns")
