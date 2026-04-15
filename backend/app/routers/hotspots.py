from fastapi import APIRouter, HTTPException, Depends, Query
from app.supabase_client import supabase, supabase_admin
from app.middleware.auth import require_role

router = APIRouter(prefix="/hotspots", tags=["Hotspots"])

# ── Helpers ────────────────────────────────────────────────────────────────────

def _get_reports_for_admin(severity: str | None = None, limit: int = 500) -> list[dict]:
    """Fetch approved reports using the service-role client (bypasses RLS)."""
    q = (
        supabase_admin.table("reports")
        .select(
            "id, latitude, longitude, address, city, state, country, "
            "severity, image_url, status, created_at, reporter_id, "
            "detections(class_name, confidence)"
        )
        .eq("status", "approved")
        .order("created_at", desc=True)
    )
    if severity:
        q = q.eq("severity", severity)
    res = q.limit(limit).execute()
    return res.data or []


def _get_reports_for_reporter(user_id: str, severity: str | None = None, limit: int = 500) -> list[dict]:
    """Fetch only approved reports for hotspot clustering.
    Hotspots represent community-level verified pollution data, not individual pending reports.
    """
    q = (
        supabase_admin.table("reports")
        .select(
            "id, latitude, longitude, address, city, state, country, "
            "severity, image_url, status, created_at, reporter_id, "
            "detections(class_name, confidence)"
        )
        .eq("status", "approved")
        .order("created_at", desc=True)
    )
    if severity:
        q = q.eq("severity", severity)
    res = q.limit(limit).execute()
    return res.data or []


# ── Summary ────────────────────────────────────────────────────────────────────

@router.get("/summary")
async def hotspot_summary(
    user=Depends(require_role("reporter", "admin")),
):
    """Quick summary stats for the hotspots dashboard header."""
    if not supabase_admin:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        if user.get("role") == "admin":
            # Use service-role client to get accurate counts across all reports
            res = supabase_admin.table("reports").select("id, severity, status").execute()
            reports = res.data or []

            approved = [r for r in reports if r.get("status") == "approved"]
            total_approved = len(approved)
            critical = sum(1 for r in approved if r.get("severity") == "critical")
            high = sum(1 for r in approved if r.get("severity") == "high")
            pending = sum(1 for r in reports if r.get("status") == "pending")

            # Class breakdown from detections across approved reports
            class_breakdown = _get_class_breakdown_for_admin()

            return {
                "total_reports": total_approved,
                "all_reports": len(reports),
                "pending_count": pending,
                "critical_count": critical,
                "high_count": high,
                "class_breakdown": class_breakdown,
            }
        else:
            # Reporters see summary over all approved reports (same community data as hotspot list)
            res = (
                supabase_admin.table("reports")
                .select("id, severity, status")
                .eq("status", "approved")
                .execute()
            )
            reports = res.data or []
            total_approved = len(reports)
            critical = sum(1 for r in reports if r.get("severity") == "critical")
            high = sum(1 for r in reports if r.get("severity") == "high")
            class_breakdown = _get_class_breakdown_for_admin()
            return {
                "total_reports": total_approved,
                "all_reports": total_approved,
                "pending_count": 0,
                "critical_count": critical,
                "high_count": high,
                "class_breakdown": class_breakdown,
            }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


def _get_class_breakdown_for_admin() -> dict:
    """Fetch detection class counts across all approved reports."""
    try:
        res = (
            supabase_admin.table("detections")
            .select("class_name, reports!inner(status)")
            .eq("reports.status", "approved")
            .execute()
        )
        from collections import defaultdict
        counts: dict = defaultdict(int)
        CLASS_LABELS = {
            "general_waste": "General Waste",
            "plastic_bag": "Plastic Bag",
            "plastic_bottle": "Plastic Bottle",
        }
        for det in (res.data or []):
            cls = det.get("class_name", "unknown")
            counts[CLASS_LABELS.get(cls, cls)] += 1
        return dict(counts)
    except Exception:
        return {}


# ── List hotspots ──────────────────────────────────────────────────────────────

@router.get("", include_in_schema=False)
@router.get("/")
async def list_hotspots(
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    severity: str | None = Query(None),
    user=Depends(require_role("reporter", "admin")),
):
    """
    Paginated hotspot list. Reporter + Admin only.
    Clusters approved reports by proximity to identify pollution hotspots.
    Admins use service-role client (bypasses RLS). Reporters see their own + approved.
    """
    if not supabase_admin:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        if user.get("role") == "admin":
            reports = _get_reports_for_admin(severity=severity, limit=limit)
        else:
            reports = _get_reports_for_reporter(user["id"], severity=severity, limit=limit)

        hotspots = _cluster_into_hotspots(reports)

        # Batch-fetch user profiles for all unique reporters across all clusters
        all_reporter_ids = list({
            rid
            for h in hotspots
            for rid in h.get("reporter_ids", [])
            if rid
        })
        user_map = _fetch_user_profiles(all_reporter_ids)

        # Embed reporter profiles into each hotspot
        for h in hotspots:
            h["reporters"] = [
                user_map[rid]
                for rid in h.get("reporter_ids", [])
                if rid in user_map
            ]

        return {
            "status": "success",
            "count": len(hotspots),
            "hotspots": hotspots,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Single hotspot drill-down ──────────────────────────────────────────────────

@router.get("/{hotspot_id}")
async def get_hotspot(
    hotspot_id: str,
    user=Depends(require_role("reporter", "admin")),
):
    """Single report detail used as a hotspot drill-down."""
    if not supabase_admin:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        if user.get("role") == "admin":
            res = (
                supabase_admin.table("reports")
                .select("*, detections(*)")
                .eq("id", hotspot_id)
                .single()
                .execute()
            )
        else:
            res = (
                supabase.table("reports")
                .select("*, detections(*)")
                .eq("id", hotspot_id)
                .or_(f"status.eq.approved,reporter_id.eq.{user['id']}")
                .single()
                .execute()
            )

        if not res.data:
            raise HTTPException(status_code=404, detail="Hotspot not found")
        return res.data
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Clustering logic ───────────────────────────────────────────────────────────

def _cluster_into_hotspots(reports: list[dict]) -> list[dict]:
    """
    Grid-based clustering: group reports whose lat/lng fall into
    the same ~500 m cell (0.005 degree grid). Aggregates detection
    class breakdowns from joined detections rows.
    Only processes reports that have valid coordinates.
    """
    from collections import defaultdict

    GRID = 0.005  # ~500 m at equator
    cells: dict[tuple[int, int], list[dict]] = defaultdict(list)

    for r in reports:
        lat = r.get("latitude")
        lng = r.get("longitude")
        if lat is None or lng is None:
            continue
        try:
            key = (round(float(lat) / GRID), round(float(lng) / GRID))
        except (TypeError, ValueError):
            continue
        cells[key].append(r)

    severity_rank = {"critical": 4, "high": 3, "medium": 2, "low": 1}

    CLASS_LABELS = {
        "general_waste": "General Waste",
        "plastic_bag": "Plastic Bag",
        "plastic_bottle": "Plastic Bottle",
    }

    MIN_REPORTS = 3  # A cell needs at least this many reports to be a hotspot

    hotspots = []
    for _cell_key, cell_reports in cells.items():
        if len(cell_reports) < MIN_REPORTS:
            continue
        avg_lat = sum(float(r["latitude"]) for r in cell_reports) / len(cell_reports)
        avg_lng = sum(float(r["longitude"]) for r in cell_reports) / len(cell_reports)

        severities = [r.get("severity", "low") for r in cell_reports]
        worst = max(severities, key=lambda s: severity_rank.get(s, 0))

        # Aggregate class breakdown from joined detections
        class_counts: dict[str, int] = defaultdict(int)
        total_objects = 0
        for r in cell_reports:
            for det in (r.get("detections") or []):
                cls = det.get("class_name", "unknown")
                class_counts[cls] += 1
                total_objects += 1

        dominant_class = (
            max(class_counts, key=lambda c: class_counts[c])
            if class_counts else "unknown"
        )

        class_breakdown = {
            CLASS_LABELS.get(k, k): v for k, v in class_counts.items()
        }

        # Sort by created_at desc to get latest report in cluster
        sorted_reports = sorted(
            cell_reports,
            key=lambda r: r.get("created_at") or "",
            reverse=True,
        )
        latest = sorted_reports[0]

        # Report IDs and unique reporter IDs in this cluster
        report_ids = [r["id"] for r in cell_reports]
        seen: set = set()
        reporter_ids: list = []
        for r in cell_reports:
            rid = r.get("reporter_id")
            if rid and rid not in seen:
                seen.add(rid)
                reporter_ids.append(rid)

        hotspots.append({
            "id": latest["id"],
            "latitude": round(avg_lat, 6),
            "longitude": round(avg_lng, 6),
            "report_count": len(cell_reports),
            "total_objects": total_objects,
            "worst_severity": worst,
            "dominant_class": CLASS_LABELS.get(dominant_class, dominant_class),
            "class_breakdown": class_breakdown,
            "address": latest.get("address"),
            "city": latest.get("city"),
            "state": latest.get("state"),
            "country": latest.get("country"),
            "latest_report": latest.get("created_at"),
            "thumbnail_url": latest.get("image_url"),
            "report_ids": report_ids,
            "reporter_ids": reporter_ids,
        })

    # Sort by report count descending (worst hotspots first)
    hotspots.sort(key=lambda h: (h["report_count"], severity_rank.get(h["worst_severity"], 0)), reverse=True)
    return hotspots


def _fetch_user_profiles(user_ids: list[str]) -> dict[str, dict]:
    """
    Batch-fetch user profiles for a list of IDs.
    Returns a dict keyed by user ID.
    """
    if not user_ids:
        return {}
    try:
        res = (
            supabase_admin.table("users")
            .select("id, full_name, email, avatar_url, role, trust_tier, trust_points, reporter_verified, is_suspended, organisation, location, created_at")
            .in_("id", user_ids)
            .execute()
        )
        return {u["id"]: u for u in (res.data or [])}
    except Exception:
        return {}
