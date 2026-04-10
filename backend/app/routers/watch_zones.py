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
    radius_meters: float = 500.0  # default 500 m watch radius
    notes: Optional[str] = None

    @field_validator("radius_meters")
    @classmethod
    def clamp_radius(cls, v: float) -> float:
        if v < 100:
            raise ValueError("Radius must be at least 100 m")
        if v > 50000:
            raise ValueError("Radius cannot exceed 50 km")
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

def _count_reports_in_zone(lat: float, lng: float, radius_m: float) -> int:
    """
    Count approved reports within radius_m metres of (lat, lng).
    Uses a simple bounding-box approximation (accurate enough for display).
    1 degree lat ≈ 111 km; 1 degree lng ≈ 111 km * cos(lat).
    """
    import math
    lat_delta = radius_m / 111_000
    lng_delta = radius_m / (111_000 * max(math.cos(math.radians(lat)), 0.001))

    try:
        res = (
            supabase.table("reports")
            .select("id")
            .eq("status", "approved")
            .gte("latitude", lat - lat_delta)
            .lte("latitude", lat + lat_delta)
            .gte("longitude", lng - lng_delta)
            .lte("longitude", lng + lng_delta)
            .execute()
        )
        return len(res.data or [])
    except Exception:
        return 0


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.get("", include_in_schema=False)
@router.get("/")
async def list_watch_zones(user=Depends(require_role("reporter", "admin"))):
    """Return all watch zones created by the authenticated reporter."""
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")
    try:
        res = (
            supabase.table("watch_zones")
            .select("*")
            .eq("reporter_id", user["id"])
            .order("created_at", desc=True)
            .execute()
        )
        zones = res.data or []

        # Enrich each zone with live report count
        for z in zones:
            z["report_count"] = _count_reports_in_zone(
                z["latitude"], z["longitude"], z["radius_meters"]
            )

        return {"zones": zones, "count": len(zones)}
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
        zone["report_count"] = _count_reports_in_zone(
            zone["latitude"], zone["longitude"], zone["radius_meters"]
        )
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

    # Verify ownership
    try:
        check = (
            supabase.table("watch_zones")
            .select("id")
            .eq("id", zone_id)
            .eq("reporter_id", user["id"])
            .single()
            .execute()
        )
        if not check.data:
            raise HTTPException(status_code=404, detail="Watch zone not found")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    patch = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not patch:
        raise HTTPException(status_code=400, detail="No fields to update")

    try:
        res = supabase_admin.table("watch_zones").update(patch).eq("id", zone_id).execute()
        return {"status": "updated", "zone": res.data[0] if res.data else {}}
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

    # Verify ownership
    try:
        check = (
            supabase.table("watch_zones")
            .select("id")
            .eq("id", zone_id)
            .eq("reporter_id", user["id"])
            .single()
            .execute()
        )
        if not check.data:
            raise HTTPException(status_code=404, detail="Watch zone not found")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    try:
        supabase_admin.table("watch_zones").delete().eq("id", zone_id).execute()
        return {"status": "deleted", "zone_id": zone_id}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
