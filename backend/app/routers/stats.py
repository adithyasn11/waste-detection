from fastapi import APIRouter
from app.supabase_client import supabase_admin, supabase
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/stats", tags=["Stats"])

# Use admin client (bypasses RLS) — these are safe public aggregate counts only
def _db():
    return supabase_admin if supabase_admin else supabase


@router.get("/public")
async def public_stats():
    """
    Returns live platform stats for the landing page.
    Uses service-role client to bypass RLS for aggregate counts.
    Each query is independent — one failure never blocks the others.
    No auth required.
    """
    reports_count  = 0
    hotspots_count = 0
    cleanups_count = 0
    cities_count   = 0

    db = _db()
    if not db:
        return {
            "reports_filed": reports_count,
            "hotspots_mapped": hotspots_count,
            "cleanups_completed": cleanups_count,
            "cities_covered": cities_count,
        }

    # Reports filed (all statuses count — shows platform activity)
    try:
        res = db.table("reports").select("id", count="exact").execute()
        reports_count = res.count or 0
    except Exception as e:
        logger.warning(f"stats: reports query failed: {e}")

    # Hotspots mapped (map pins)
    try:
        res = db.table("map_pins").select("id", count="exact").execute()
        hotspots_count = res.count or 0
    except Exception as e:
        logger.warning(f"stats: map_pins query failed: {e}")

    # Cleanups completed
    try:
        res = (
            db.table("cleanup_tasks")
            .select("id", count="exact")
            .eq("status", "completed")
            .execute()
        )
        cleanups_count = res.count or 0
    except Exception as e:
        logger.warning(f"stats: cleanup_tasks query failed: {e}")

    # Cities covered (distinct non-null cities across all reports)
    try:
        res = (
            db.table("reports")
            .select("city")
            .not_.is_("city", "null")
            .execute()
        )
        cities_set = {
            r["city"].strip().lower()
            for r in (res.data or [])
            if r.get("city") and r["city"].strip()
        }
        cities_count = len(cities_set)
    except Exception as e:
        logger.warning(f"stats: cities query failed: {e}")

    return {
        "reports_filed":    reports_count,
        "hotspots_mapped":  hotspots_count,
        "cleanups_completed": cleanups_count,
        "cities_covered":   cities_count,
    }
