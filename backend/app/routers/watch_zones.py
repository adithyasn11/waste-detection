from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, field_validator
from typing import Optional
from app.supabase_client import supabase, supabase_admin
from app.middleware.auth import require_role, validate_csrf

router = APIRouter(prefix="/watch-zones", tags=["Watch Zones"])

# ── Schemas ───────────────────────────────────────────────────────────────────

class WatchZoneCreate(BaseModel):
    name: str
    latitude: float
    longitude: float
    radius_meters: float = 500.0
    notes: Optional[str] = None

    @field_validator("name")
    @classmethod
    def name_nonempty(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name cannot be empty")
        if len(v) > 120:
            raise ValueError("Name cannot exceed 120 characters")
        return v

    @field_validator("radius_meters")
    @classmethod
    def clamp_radius(cls, v: float) -> float:
        if v < 50:
            raise ValueError("Radius must be at least 50 m")
        if v > 100_000:
            raise ValueError("Radius cannot exceed 100 km")
        return v

    @field_validator("latitude")
    @classmethod
    def validate_lat(cls, v: float) -> float:
        if not -90 <= v <= 90:
            raise ValueError("Latitude must be between -90 and 90")
        return v

    @field_validator("longitude")
    @classmethod
    def validate_lng(cls, v: float) -> float:
        if not -180 <= v <= 180:
            raise ValueError("Longitude must be between -180 and 180")
        return v


class WatchZoneUpdate(BaseModel):
    name: Optional[str] = None
    radius_meters: Optional[float] = None
    notes: Optional[str] = None
    is_active: Optional[bool] = None


# ── Helpers ───────────────────────────────────────────────────────────────────

def _bbox(lat: float, lng: float, radius_m: float) -> tuple[float, float, float, float]:
    """Return (lat_min, lat_max, lng_min, lng_max) bounding box for radius_m metres."""
    import math
    lat_delta = radius_m / 111_000
    lng_delta = radius_m / (111_000 * max(math.cos(math.radians(lat)), 0.001))
    return lat - lat_delta, lat + lat_delta, lng - lng_delta, lng + lng_delta


def _count_reports_in_zone(lat: float, lng: float, radius_m: float) -> int:
    """Count approved reports inside the zone bounding box (supabase_admin = no RLS)."""
    lat_min, lat_max, lng_min, lng_max = _bbox(lat, lng, radius_m)
    try:
        res = (
            supabase_admin.table("reports")
            .select("id", count="exact")
            .eq("status", "approved")
            .gte("latitude", lat_min).lte("latitude", lat_max)
            .gte("longitude", lng_min).lte("longitude", lng_max)
            .execute()
        )
        return res.count or len(res.data or [])
    except Exception:
        return 0


def _detailed_reports_in_zone(lat: float, lng: float, radius_m: float, limit: int = 50) -> list[dict]:
    """
    Fetch full report data for every approved report inside the zone bounding box.
    Detections are fetched in a separate step to avoid join failures.
    """
    lat_min, lat_max, lng_min, lng_max = _bbox(lat, lng, radius_m)

    # Step 1: fetch base report columns (only columns that exist in the table)
    res = (
        supabase_admin.table("reports")
        .select(
            "id, severity, city, address, state, country, created_at, image_url, "
            "latitude, longitude, description, estimated_waste_kg, reporter_id"
        )
        .eq("status", "approved")
        .gte("latitude", lat_min).lte("latitude", lat_max)
        .gte("longitude", lng_min).lte("longitude", lng_max)
        .order("created_at", desc=True)
        .limit(limit)
        .execute()
    )
    reports = res.data or []
    if not reports:
        return []

    # Step 2: fetch detections for those report ids
    report_ids = [r["id"] for r in reports]
    try:
        det_res = (
            supabase_admin.table("detections")
            .select("report_id, class_name, confidence")
            .in_("report_id", report_ids)
            .execute()
        )
        dets_by_report: dict[str, list] = {}
        for d in (det_res.data or []):
            dets_by_report.setdefault(d["report_id"], []).append(
                {"class_name": d["class_name"], "confidence": d["confidence"]}
            )
    except Exception:
        dets_by_report = {}

    # Step 3: enrich each report with detections + computed fields
    for r in reports:
        dets = dets_by_report.get(r["id"], [])
        r["detections"] = dets
        r["total_objects"] = len(dets)
        classes = [d["class_name"] for d in dets]
        r["primary_class"] = max(set(classes), key=classes.count) if classes else None
        r["avg_confidence"] = (
            round(sum(d["confidence"] for d in dets) / len(dets), 4) if dets else None
        )

    return reports


def _fetch_reporter_profiles(reporter_ids: list[str]) -> dict[str, dict]:
    """Batch-fetch user profiles keyed by user id."""
    if not reporter_ids:
        return {}
    try:
        res = (
            supabase_admin.table("users")
            .select("id, full_name, email, avatar_url, role, trust_tier, trust_points, reporter_verified, organisation, location, created_at")
            .in_("id", reporter_ids)
            .execute()
        )
        return {u["id"]: u for u in (res.data or [])}
    except Exception:
        return {}


def _compute_zone_stats(reports: list[dict]) -> dict:
    """Aggregate severity, class, objects across all reports in the zone."""
    CLASS_LABELS = {
        "general_waste": "General Waste",
        "plastic_bag": "Plastic Bag",
        "plastic_bottle": "Plastic Bottle",
    }
    severity_counts: dict = {}
    class_counts: dict = {}
    total_objects = 0

    for r in reports:
        sev = r.get("severity", "low")
        severity_counts[sev] = severity_counts.get(sev, 0) + 1
        for det in (r.get("detections") or []):
            label = CLASS_LABELS.get(det.get("class_name", ""), det.get("class_name", "unknown"))
            class_counts[label] = class_counts.get(label, 0) + 1
            total_objects += 1

    dates = sorted(r["created_at"] for r in reports if r.get("created_at"))
    unique_reporters = len({r["reporter_id"] for r in reports if r.get("reporter_id")})

    return {
        "total_reports": len(reports),
        "severity_breakdown": severity_counts,
        "class_breakdown": class_counts,
        "total_objects": total_objects,
        "unique_reporters": unique_reporters,
        "oldest_report": dates[0] if dates else None,
        "newest_report": dates[-1] if dates else None,
    }


def _verify_zone_ownership(zone_id: str, user_id: str) -> dict:
    """Returns the zone row. Raises 404 / 403 on failure."""
    try:
        res = (
            supabase_admin.table("watch_zones")
            .select("id, reporter_id, latitude, longitude, radius_meters, name")
            .eq("id", zone_id)
            .execute()
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    rows = res.data or []
    if not rows:
        raise HTTPException(status_code=404, detail="Watch zone not found")
    if rows[0].get("reporter_id") != user_id:
        raise HTTPException(status_code=403, detail="Not your watch zone")
    return rows[0]


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.get("", include_in_schema=False)
@router.get("/")
async def list_watch_zones(user=Depends(require_role("reporter", "admin"))):
    """Return all watch zones for the authenticated reporter with live report counts."""
    if not supabase_admin:
        raise HTTPException(status_code=500, detail="Database not configured")
    try:
        res = (
            supabase_admin.table("watch_zones")
            .select("*")
            .eq("reporter_id", user["id"])
            .order("created_at", desc=True)
            .execute()
        )
        zones = res.data or []
        for z in zones:
            z["report_count"] = _count_reports_in_zone(z["latitude"], z["longitude"], z["radius_meters"])
        return {"zones": zones, "count": len(zones)}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("", include_in_schema=False, dependencies=[Depends(validate_csrf)])
@router.post("/", dependencies=[Depends(validate_csrf)])
async def create_watch_zone(
    payload: WatchZoneCreate,
    user=Depends(require_role("reporter", "admin")),
):
    """Create a new watch zone for the authenticated reporter."""
    if not supabase_admin:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        existing = (
            supabase_admin.table("watch_zones")
            .select("id", count="exact")
            .eq("reporter_id", user["id"])
            .execute()
        )
        if (existing.count or 0) >= 20:
            raise HTTPException(status_code=400, detail="Maximum of 20 watch zones allowed per reporter")
    except HTTPException:
        raise
    except Exception:
        pass

    try:
        res = supabase_admin.table("watch_zones").insert({
            "reporter_id": user["id"],
            "name": payload.name,
            "latitude": payload.latitude,
            "longitude": payload.longitude,
            "radius_meters": payload.radius_meters,
            "notes": payload.notes,
            "is_active": True,
        }).execute()
        if not res.data:
            raise HTTPException(status_code=500, detail="Failed to create watch zone")
        zone = res.data[0]
        zone["report_count"] = _count_reports_in_zone(zone["latitude"], zone["longitude"], zone["radius_meters"])
        return {"status": "created", "zone": zone}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{zone_id}", dependencies=[Depends(validate_csrf)])
async def update_watch_zone(
    zone_id: str,
    payload: WatchZoneUpdate,
    user=Depends(require_role("reporter", "admin")),
):
    """Update a watch zone owned by the authenticated reporter."""
    if not supabase_admin:
        raise HTTPException(status_code=500, detail="Database not configured")

    _verify_zone_ownership(zone_id, user["id"])

    patch = {k: v for k, v in payload.model_dump().items() if v is not None}
    if payload.is_active is not None:
        patch["is_active"] = payload.is_active
    if not patch:
        raise HTTPException(status_code=400, detail="No fields to update")

    try:
        res = supabase_admin.table("watch_zones").update(patch).eq("id", zone_id).execute()
        zone = res.data[0] if res.data else {}
        if zone:
            zone["report_count"] = _count_reports_in_zone(zone["latitude"], zone["longitude"], zone["radius_meters"])
        return {"status": "updated", "zone": zone}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{zone_id}", dependencies=[Depends(validate_csrf)])
async def delete_watch_zone(
    zone_id: str,
    user=Depends(require_role("reporter", "admin")),
):
    """Delete a watch zone owned by the authenticated reporter."""
    if not supabase_admin:
        raise HTTPException(status_code=500, detail="Database not configured")
    _verify_zone_ownership(zone_id, user["id"])
    try:
        supabase_admin.table("watch_zones").delete().eq("id", zone_id).execute()
        return {"status": "deleted", "zone_id": zone_id}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{zone_id}/reports")
async def get_zone_reports(
    zone_id: str,
    user=Depends(require_role("reporter", "admin")),
):
    """
    Return all approved reports inside the zone, enriched with:
    - Full report fields (description, image, coordinates, waste estimates)
    - Reporter profile (name, avatar, trust tier, verified status)
    - Detection breakdown (class + confidence)
    - Aggregate stats (severity breakdown, class breakdown, unique reporters, date range)
    """
    if not supabase_admin:
        raise HTTPException(status_code=500, detail="Database not configured")

    zone = _verify_zone_ownership(zone_id, user["id"])

    try:
        reports = _detailed_reports_in_zone(zone["latitude"], zone["longitude"], zone["radius_meters"])
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch reports: {e}")

    # Batch-fetch reporter profiles for all unique submitters
    reporter_ids = list({r["reporter_id"] for r in reports if r.get("reporter_id")})
    reporter_map = _fetch_reporter_profiles(reporter_ids)

    for r in reports:
        rid = r.get("reporter_id")
        r["reporter"] = reporter_map.get(rid) if rid else None

    stats = _compute_zone_stats(reports)

    return {
        "zone_name": zone["name"],
        "stats": stats,
        "reports": reports,
    }
