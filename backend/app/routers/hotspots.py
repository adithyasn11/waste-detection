from fastapi import APIRouter, HTTPException, Depends, Query
from app.supabase_client import supabase
from app.middleware.auth import require_role

router = APIRouter(prefix="/hotspots", tags=["Hotspots"])


@router.get("/summary")
async def hotspot_summary(
    user=Depends(require_role("reporter", "admin")),
):
    """Quick summary stats for the hotspots dashboard header."""
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        # Admins see all reports; reporters see their own + all approved
        if user.get("role") == "admin":
            res = supabase.table("reports").select("id, severity").execute()
        else:
            res = (
                supabase.table("reports")
                .select("id, severity")
                .or_(f"status.eq.approved,reporter_id.eq.{user['id']}")
                .execute()
            )
        reports = res.data or []

        total = len(reports)
        critical = sum(1 for r in reports if r.get("severity") == "critical")
        high = sum(1 for r in reports if r.get("severity") == "high")

        return {
            "total_reports": total,
            "critical_count": critical,
            "high_count": high,
            "class_breakdown": {},
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("", include_in_schema=False)
@router.get("/")
async def list_hotspots(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    severity: str | None = Query(None),
    user=Depends(require_role("reporter", "admin")),
):
    """
    Paginated hotspot list. Reporter + Admin only.
    Clusters reports by proximity to identify pollution hotspots.
    Reporters see their own reports (any status) + all approved reports.
    Admins see everything.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        # Fetch reports with their detections joined
        if user.get("role") == "admin":
            query = (
                supabase.table("reports")
                .select(
                    "id, latitude, longitude, address, city, state, country, "
                    "severity, image_url, status, created_at, reporter_id, "
                    "detections(class_name, confidence)"
                )
                .order("created_at", desc=True)
            )
        else:
            # Reporter sees their own reports (all statuses) + other approved reports
            query = (
                supabase.table("reports")
                .select(
                    "id, latitude, longitude, address, city, state, country, "
                    "severity, image_url, status, created_at, reporter_id, "
                    "detections(class_name, confidence)"
                )
                .or_(f"status.eq.approved,reporter_id.eq.{user['id']}")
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


@router.get("/{hotspot_id}")
async def get_hotspot(
    hotspot_id: str,
    user=Depends(require_role("reporter", "admin")),
):
    """Single report detail used as a hotspot drill-down."""
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        query = (
            supabase.table("reports")
            .select("*, detections(*)")
            .eq("id", hotspot_id)
        )
        # Reporters can only see approved reports or their own
        if user.get("role") != "admin":
            query = query.or_(f"status.eq.approved,reporter_id.eq.{user['id']}")

        res = query.single().execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Hotspot not found")
        return res.data
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


def _cluster_into_hotspots(reports: list[dict]) -> list[dict]:
    """
    Grid-based clustering: group reports whose lat/lng fall into
    the same ~500 m cell (0.005 degree grid). Aggregates detection
    class breakdowns from joined detections rows.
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

    severity_rank = {"critical": 4, "high": 3, "medium": 2, "low": 1}

    CLASS_LABELS = {
        "general_waste": "General Waste",
        "plastic_bag": "Plastic Bag",
        "plastic_bottle": "Plastic Bottle",
    }

    hotspots = []
    for _cell_key, cell_reports in cells.items():
        avg_lat = sum(r["latitude"] for r in cell_reports) / len(cell_reports)
        avg_lng = sum(r["longitude"] for r in cell_reports) / len(cell_reports)

        severities = [r.get("severity", "low") for r in cell_reports]
        worst = max(severities, key=lambda s: severity_rank.get(s, 0))

        # Aggregate class breakdown from detections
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
        # Use human-readable labels in breakdown keys
        class_breakdown = {
            CLASS_LABELS.get(k, k): v for k, v in class_counts.items()
        }

        # Sort cell_reports by created_at descending for latest
        sorted_reports = sorted(
            cell_reports,
            key=lambda r: r.get("created_at") or "",
            reverse=True,
        )
        latest = sorted_reports[0]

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
            "latest_report": latest.get("created_at"),
            "thumbnail_url": latest.get("image_url"),
        })

    # Sort by report count descending (worst hotspots first)
    hotspots.sort(key=lambda h: h["report_count"], reverse=True)
    return hotspots
