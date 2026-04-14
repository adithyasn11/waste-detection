"""
Duplicates Router
=================
Detects near-duplicate reports based on geographic proximity and detection class overlap.
Admin can confirm or dismiss pairs. Reporter can flag a report as a duplicate.
"""

from fastapi import APIRouter, HTTPException, Depends, Query
from pydantic import BaseModel
from typing import Optional, List, Dict, Tuple, Set, Any
from app.supabase_client import supabase_admin
from app.middleware.auth import validate_csrf, require_role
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


def _normalize_pair_ids(report_a_id: str, report_b_id: str) -> Tuple[str, str]:
    """Store pair order deterministically so uniqueness checks stay consistent."""
    a = str(report_a_id or "").strip()
    b = str(report_b_id or "").strip()
    if not a or not b:
        raise ValueError("Both report IDs are required")
    return (a, b) if a < b else (b, a)


async def _enrich_pairs_with_reports(pairs: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Attach report summaries (including image URLs) for both sides of each pair."""
    if not pairs:
        return pairs

    report_ids: Set[str] = set()
    for pair in pairs:
        if pair.get("report_a_id"):
            report_ids.add(pair["report_a_id"])
        if pair.get("report_b_id"):
            report_ids.add(pair["report_b_id"])

    reports_by_id: Dict[str, Dict[str, Any]] = {}
    if report_ids:
        # Some deployments may not have thumbnail_url in the reports table yet.
        # Query the common columns first and keep image fallback logic schema-safe.
        rep_resp = (
            supabase_admin
            .table("reports")
            .select("id, image_url, city, address, severity, created_at")
            .in_("id", list(report_ids))
            .execute()
        )
        for r in (rep_resp.data or []):
            rid = r.get("id")
            if not rid:
                continue
            reports_by_id[rid] = {
                "id": rid,
                "image_url": r.get("image_url") or r.get("media_url"),
                "city": r.get("city"),
                "address": r.get("address"),
                "severity": r.get("severity"),
                "created_at": r.get("created_at"),
            }

    enriched: List[Dict[str, Any]] = []
    for pair in pairs:
        enriched.append({
            **pair,
            "report_a": reports_by_id.get(pair.get("report_a_id")),
            "report_b": reports_by_id.get(pair.get("report_b_id")),
        })
    return enriched


# ── Public/Admin list ──────────────────────────────────────────────────────────

@router.get("")
async def list_duplicates(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    status: Optional[str] = Query(default=None),
    user: dict = Depends(require_role("admin")),
):
    """
    Returns known duplicate pairs from the duplicate_pairs table.
    If none exist yet, auto-detects from recent reports and stores them.
    """
    try:
        # Try to read existing pairs
        q = supabase_admin.table("duplicate_pairs").select("*", count="exact").order("created_at", desc=True)
        if status:
            q = q.eq("status", status)
        resp = q.range(offset, offset + limit - 1).execute()
        pairs = resp.data or []

        # If no pairs exist, auto-detect and store
        if not pairs and offset == 0 and not status:
            await _detect_and_store_duplicates()
            refreshed = supabase_admin.table("duplicate_pairs").select("*", count="exact").order("created_at", desc=True).range(0, limit - 1).execute()
            pairs = await _enrich_pairs_with_reports(refreshed.data or [])
            return {"duplicates": pairs, "count": refreshed.count or len(pairs)}

        pairs = await _enrich_pairs_with_reports(pairs)
        return {"duplicates": pairs, "count": resp.count or len(pairs)}
    except Exception as e:
        logger.error(f"list_duplicates error: {e}")
        msg = str(e).lower()
        if "duplicate_pairs" in msg and ("does not exist" in msg or "relation" in msg):
            raise HTTPException(status_code=500, detail="duplicate_pairs table is missing. Run latest database migrations.")
        raise HTTPException(status_code=500, detail="Failed to fetch duplicates")


@router.post("/detect", dependencies=[Depends(validate_csrf)])
async def run_duplicate_detection(user: dict = Depends(require_role("admin"))):
    """Admin triggers a fresh duplicate detection scan."""
    try:
        pairs = await _detect_and_store_duplicates()
        pairs = await _enrich_pairs_with_reports(pairs)
        return {"detected": len(pairs), "pairs": pairs}
    except Exception as e:
        msg = str(e).lower()
        if "duplicate_pairs" in msg and ("does not exist" in msg or "relation" in msg):
            raise HTTPException(status_code=500, detail="duplicate_pairs table is missing. Run latest database migrations.")
        raise HTTPException(status_code=500, detail="Duplicate scan failed")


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
            .update({
                "status": new_status,
                "reviewed_by": user["id"],
                "reviewed_at": datetime.now(timezone.utc).isoformat(),
            })
            .eq("id", pair_id)
            .execute()
        )
        if not resp.data:
            raise HTTPException(status_code=404, detail="Duplicate pair not found")
        return resp.data[0]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"review_duplicate error: {e}")
        raise HTTPException(status_code=500, detail="Failed to review duplicate")


# ── Internal detection logic ───────────────────────────────────────────────────

async def _detect_and_store_duplicates() -> list:
    """
    Scans approved reports, clusters them by proximity, then for each cluster
    pairs every later report only against the EARLIEST one (the canonical original).
    This avoids the O(n²) combinatorial explosion where N co-located reports
    produce N*(N-1)/2 pairs — instead each cluster of size N produces N-1 pairs.
    """
    try:
        resp = (
            supabase_admin.table("reports")
            .select("id, latitude, longitude, severity, created_at")
            .eq("status", "approved")
            .order("created_at", desc=False)   # oldest first so first in cluster = original
            .limit(500)
            .execute()
        )
        reports = [r for r in (resp.data or []) if r.get("latitude") is not None and r.get("longitude") is not None]

        # Fetch existing pairs to avoid re-inserting
        existing_resp = supabase_admin.table("duplicate_pairs").select("report_a_id, report_b_id").execute()
        existing: Set[Tuple[str, str]] = set()
        for r in (existing_resp.data or []):
            ra = r.get("report_a_id")
            rb = r.get("report_b_id")
            if ra and rb:
                existing.add(_normalize_pair_ids(ra, rb))

        # Union-Find to cluster reports by proximity
        parent = {r["id"]: r["id"] for r in reports}

        def find(x: str) -> str:
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x

        def union(x: str, y: str):
            parent[find(x)] = find(y)

        # Pre-compute distances and build clusters
        pair_distances: Dict[Tuple[str, str], float] = {}
        for i in range(len(reports)):
            for j in range(i + 1, len(reports)):
                a, b = reports[i], reports[j]
                dist = haversine_m(a["latitude"], a["longitude"], b["latitude"], b["longitude"])
                if dist <= DISTANCE_THRESHOLD_METERS:
                    pair_distances[_normalize_pair_ids(a["id"], b["id"])] = dist
                    union(a["id"], b["id"])

        # Group reports by cluster root
        clusters: Dict[str, List[Dict]] = {}
        for r in reports:
            root = find(r["id"])
            clusters.setdefault(root, []).append(r)

        # For each cluster, pair every member against the oldest report only
        new_pairs: List[Dict] = []
        for members in clusters.values():
            if len(members) < 2:
                continue
            # members are already sorted oldest→newest (query was asc)
            original = members[0]
            for duplicate in members[1:]:
                pair_key = _normalize_pair_ids(original["id"], duplicate["id"])
                if pair_key in existing:
                    continue
                dist = pair_distances.get(pair_key) or haversine_m(
                    original["latitude"], original["longitude"],
                    duplicate["latitude"], duplicate["longitude"],
                )
                score = round(max(0.0, 1.0 - dist / DISTANCE_THRESHOLD_METERS), 4)
                new_pairs.append({
                    "report_a_id": pair_key[0],
                    "report_b_id": pair_key[1],
                    "similarity_score": score,
                    "distance_meters": round(dist, 1),
                    "status": "pending",
                })
                existing.add(pair_key)

        if new_pairs:
            ins_resp = supabase_admin.table("duplicate_pairs").insert(new_pairs).execute()
            return ins_resp.data or []

        existing_all = supabase_admin.table("duplicate_pairs").select("*").order("created_at", desc=True).limit(50).execute()
        return existing_all.data or []
    except Exception as e:
        logger.error(f"_detect_and_store_duplicates error: {e}")
        raise
