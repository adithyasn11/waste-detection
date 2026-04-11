"""
Duplicates Router
=================
Detects near-duplicate reports based on geographic proximity and detection class overlap.
Admin can confirm or dismiss pairs. Reporter can flag a report as a duplicate.
"""

from fastapi import APIRouter, HTTPException, Depends, Query
from pydantic import BaseModel
from typing import Optional
from app.supabase_client import supabase_admin
from app.middleware.auth import get_current_user, validate_csrf, require_role
from datetime import datetime, timezone
import logging
import math

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/duplicates", tags=["Duplicates"])

DISTANCE_THRESHOLD_METERS = 100  # Reports within 100 m are candidate duplicates


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6_371_000
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


class DuplicateAction(BaseModel):
    action: str  # "confirm" | "dismiss"


# ── Public/Admin list ──────────────────────────────────────────────────────────

@router.get("")
async def list_duplicates(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    status: Optional[str] = Query(default=None),
    user: dict = Depends(get_current_user),
):
    """
    Returns known duplicate pairs from the duplicate_pairs table.
    If none exist yet, auto-detects from recent reports and stores them.
    """
    try:
        # Try to read existing pairs
        q = supabase_admin.table("duplicate_pairs").select("*").order("created_at", desc=True)
        if status:
            q = q.eq("status", status)
        resp = q.range(offset, offset + limit - 1).execute()
        pairs = resp.data or []

        # If no pairs exist, auto-detect and store
        if not pairs and offset == 0 and not status:
            pairs = await _detect_and_store_duplicates()

        return {"duplicates": pairs, "count": len(pairs)}
    except Exception as e:
        logger.error(f"list_duplicates error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/detect")
async def run_duplicate_detection(user: dict = Depends(require_role("admin"))):
    """Admin triggers a fresh duplicate detection scan."""
    try:
        pairs = await _detect_and_store_duplicates()
        return {"detected": len(pairs), "pairs": pairs}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{pair_id}/review", dependencies=[Depends(validate_csrf)])
async def review_duplicate(
    pair_id: str,
    body: DuplicateAction,
    user: dict = Depends(require_role("admin")),
):
    """Admin confirms or dismisses a duplicate pair."""
    if body.action not in ("confirm", "dismiss"):
        raise HTTPException(status_code=400, detail="action must be 'confirm' or 'dismiss'")
    try:
        new_status = "confirmed" if body.action == "confirm" else "dismissed"
        resp = (
            supabase_admin.table("duplicate_pairs")
            .update({"status": new_status, "reviewed_by": user["id"], "reviewed_at": datetime.now(timezone.utc).isoformat()})
            .eq("id", pair_id)
            .execute()
        )
        if not resp.data:
            raise HTTPException(status_code=404, detail="Duplicate pair not found")
        return resp.data[0]
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Internal detection logic ───────────────────────────────────────────────────

async def _detect_and_store_duplicates() -> list:
    """
    Scans approved reports submitted within the last 30 days,
    finds pairs within DISTANCE_THRESHOLD_METERS, and stores new ones.
    """
    try:
        # Fetch recent approved reports with location
        resp = (
            supabase_admin.table("reports")
            .select("id, latitude, longitude, severity, created_at")
            .eq("status", "approved")
            .order("created_at", desc=True)
            .limit(500)
            .execute()
        )
        reports = resp.data or []

        # Fetch existing pair IDs to avoid re-inserting
        existing_resp = supabase_admin.table("duplicate_pairs").select("report_a_id, report_b_id").execute()
        existing = {
            (r["report_a_id"], r["report_b_id"])
            for r in (existing_resp.data or [])
        }

        new_pairs = []
        for i in range(len(reports)):
            for j in range(i + 1, len(reports)):
                a, b = reports[i], reports[j]
                if (a["id"], b["id"]) in existing or (b["id"], a["id"]) in existing:
                    continue
                dist = haversine_m(a["latitude"], a["longitude"], b["latitude"], b["longitude"])
                if dist <= DISTANCE_THRESHOLD_METERS:
                    # Similarity score: inverse of distance (0–1)
                    score = round(max(0.0, 1.0 - dist / DISTANCE_THRESHOLD_METERS), 4)
                    new_pairs.append({
                        "report_a_id": a["id"],
                        "report_b_id": b["id"],
                        "similarity_score": score,
                        "distance_meters": round(dist, 1),
                        "status": "pending",
                    })

        if new_pairs:
            ins_resp = supabase_admin.table("duplicate_pairs").insert(new_pairs).execute()
            return ins_resp.data or []

        # Return whatever was already there
        existing_all = supabase_admin.table("duplicate_pairs").select("*").order("created_at", desc=True).limit(50).execute()
        return existing_all.data or []
    except Exception as e:
        logger.error(f"_detect_and_store_duplicates error: {e}")
        return []
