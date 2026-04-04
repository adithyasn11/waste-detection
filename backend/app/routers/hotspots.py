from fastapi import APIRouter, HTTPException, Depends, Query
from app.supabase_client import supabase
from app.middleware.auth import require_role

router = APIRouter(prefix="/hotspots", tags=["Hotspots"])


@router.get("/")
async def list_hotspots(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    severity: str | None = Query(None),
    user=Depends(require_role("reporter", "admin")),
):
    """
    Paginated hotspot list. Reporter + Admin only.
    Aggregates reports by proximity to identify pollution hotspots.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        query = (
            supabase.table("reports")
            .select(
                "id, latitude, longitude, address, city, state, country, "
                "severity, primary_class, avg_confidence, total_objects, "
                "media_url, thumbnail_url, status, created_at"
            )
            .eq("status", "approved")
            .order("created_at", desc=True)
        )

        if severity:
            query = query.eq("severity", severity)

        res = query.range(offset, offset + limit - 1).execute()
        reports = res.data or []

        # Cluster reports into hotspots by proximity (~500m radius)
        hotspots = _cluster_into_hotspots(reports)

        return {
            "status": "success",
            "count": len(hotspots),
            "hotspots": hotspots,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/summary")
async def hotspot_summary(
    user=Depends(require_role("reporter", "admin")),
):
    """
    Quick summary stats for the hotspots dashboard header.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        res = (
            supabase.table("reports")
            .select("id, severity, primary_class, created_at")
            .eq("status", "approved")
            .execute()
        )
        reports = res.data or []

        total = len(reports)
        critical = sum(1 for r in reports if r.get("severity") == "critical")
        high = sum(1 for r in reports if r.get("severity") == "high")

        # Class breakdown
        class_counts: dict[str, int] = {}
        for r in reports:
            cls = r.get("primary_class") or "unknown"
            class_counts[cls] = class_counts.get(cls, 0) + 1

        return {
            "total_reports": total,
            "critical_count": critical,
            "high_count": high,
            "class_breakdown": class_counts,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{hotspot_id}")
async def get_hotspot(
    hotspot_id: str,
    user=Depends(require_role("reporter", "admin")),
):
    """
    Single report detail used as a hotspot drill-down. Reporter + Admin only.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        res = (
            supabase.table("reports")
            .select("*, detections(*)")
            .eq("id", hotspot_id)
            .eq("status", "approved")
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


def _cluster_into_hotspots(reports: list[dict]) -> list[dict]:
    """
    Simple grid-based clustering: group reports whose lat/lng fall into
    the same ~500 m cell (0.005 degree grid). Returns one hotspot per cell
    with aggregated stats.
    """
    from collections import defaultdict

    GRID = 0.005  # ~500 m at equator
    cells: dict[tuple[int, int], list[dict]] = defaultdict(list)

    for r in reports:
        lat = r.get("latitude")
        lng = r.get("longitude")
        if lat is None or lng is None:
            continue
        key = (round(lat / GRID), round(lng / GRID))
        cells[key].append(r)

    hotspots = []
    for cell_key, cell_reports in cells.items():
        avg_lat = sum(r["latitude"] for r in cell_reports) / len(cell_reports)
        avg_lng = sum(r["longitude"] for r in cell_reports) / len(cell_reports)

        severities = [r.get("severity", "low") for r in cell_reports]
        severity_rank = {"critical": 4, "high": 3, "medium": 2, "low": 1}
        worst = max(severities, key=lambda s: severity_rank.get(s, 0))

        classes: dict[str, int] = {}
        for r in cell_reports:
            cls = r.get("primary_class") or "unknown"
            classes[cls] = classes.get(cls, 0) + 1
        dominant_class = max(classes, key=classes.get)  # type: ignore[arg-type]

        total_objects = sum(r.get("total_objects", 0) for r in cell_reports)

        hotspots.append({
            "id": cell_reports[0]["id"],
            "latitude": round(avg_lat, 6),
            "longitude": round(avg_lng, 6),
            "report_count": len(cell_reports),
            "total_objects": total_objects,
            "worst_severity": worst,
            "dominant_class": dominant_class,
            "class_breakdown": classes,
            "address": cell_reports[0].get("address"),
            "city": cell_reports[0].get("city"),
            "state": cell_reports[0].get("state"),
            "latest_report": cell_reports[0].get("created_at"),
            "thumbnail_url": cell_reports[0].get("thumbnail_url") or cell_reports[0].get("media_url"),
        })

    # Sort by report count descending (worst hotspots first)
    hotspots.sort(key=lambda h: h["report_count"], reverse=True)
    return hotspots
