from fastapi import APIRouter, HTTPException, Depends
from app.supabase_client import supabase_admin
from app.middleware.auth import get_current_user, require_role
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/impact", tags=["Impact"])


@router.get("/me")
async def reporter_impact(user=Depends(require_role("reporter", "admin"))):
    """
    Returns the authenticated reporter's personal environmental impact stats.
    Derived from:
      - cleanup_tasks (completed tasks assigned to the user)
      - analytics row (totals maintained by the system)
      - impact_log (detailed per-cleanup entries if present)
      - reports (submitted by this user)
    """
    try:
        uid = user["id"]

        # ── 1. Completed cleanup tasks for this reporter ─────────────────────
        tasks_resp = (
            supabase_admin
            .table("cleanup_tasks")
            .select(
                "id, status, priority, completed_at, created_at, "
                "reports(id, address, severity, estimated_waste_kg, latitude, longitude)"
            )
            .eq("assigned_to", uid)
            .eq("status", "completed")
            .order("completed_at", desc=True)
            .execute()
        )
        completed_tasks = tasks_resp.data or []

        # ── 2. All tasks (for in-progress + pending counts) ──────────────────
        all_tasks_resp = (
            supabase_admin
            .table("cleanup_tasks")
            .select("id, status")
            .eq("assigned_to", uid)
            .execute()
        )
        all_tasks = all_tasks_resp.data or []

        tasks_by_status: dict[str, int] = {}
        for t in all_tasks:
            s = t.get("status", "unknown")
            tasks_by_status[s] = tasks_by_status.get(s, 0) + 1

        # ── 3. Analytics row for this user ───────────────────────────────────
        analytics_resp = (
            supabase_admin
            .table("analytics")
            .select("*")
            .eq("user_id", uid)
            .execute()
        )
        analytics = analytics_resp.data[0] if analytics_resp.data else {}

        # ── 4. Impact log entries for this reporter ──────────────────────────
        impact_resp = (
            supabase_admin
            .table("impact_log")
            .select("*")
            .eq("reporter_id", uid)
            .order("logged_at", desc=True)
            .execute()
        )
        impact_entries = impact_resp.data or []

        # ── 5. Reports submitted by this user (count only) ───────────────────
        reports_resp = (
            supabase_admin
            .table("reports")
            .select("id", count="exact")
            .eq("reporter_id", uid)
            .execute()
        )
        total_reports_submitted = reports_resp.count or 0

        # ── 6. Derive aggregate waste stats ──────────────────────────────────
        # Priority: use impact_log if populated, else estimate from tasks/reports
        if impact_entries:
            total_waste_kg = sum(e.get("waste_kg", 0) or 0 for e in impact_entries)
            total_bags = sum(e.get("bags_collected", 0) or 0 for e in impact_entries)
        else:
            # Estimate: sum estimated_waste_kg from linked reports of completed tasks
            total_waste_kg = 0.0
            total_bags = 0
            for t in completed_tasks:
                report = t.get("reports")
                if report and report.get("estimated_waste_kg"):
                    total_waste_kg += report["estimated_waste_kg"]

        # Also pull from analytics.total_waste_kg as a fallback
        if total_waste_kg == 0 and analytics.get("total_waste_kg"):
            total_waste_kg = analytics["total_waste_kg"] or 0.0

        cleanups_completed = len(completed_tasks)
        plastic_bottles_equivalent = round(total_waste_kg / 0.025) if total_waste_kg else 0
        co2_saved_kg = round(total_waste_kg * 6, 2) if total_waste_kg else 0

        # ── 7. Timeline: cleanups per month (last 12 months) ─────────────────
        from collections import defaultdict
        monthly: dict[str, dict] = defaultdict(lambda: {"cleanups": 0, "waste_kg": 0.0})

        for t in completed_tasks:
            dt_str = t.get("completed_at") or t.get("created_at")
            if dt_str:
                month_key = dt_str[:7]  # "YYYY-MM"
                monthly[month_key]["cleanups"] += 1

        for e in impact_entries:
            dt_str = e.get("logged_at", "")
            if dt_str:
                month_key = dt_str[:7]
                monthly[month_key]["waste_kg"] += e.get("waste_kg", 0) or 0

        timeline = sorted(
            [{"month": k, **v} for k, v in monthly.items()],
            key=lambda x: x["month"],
        )[-12:]

        # ── 8. Trust info ─────────────────────────────────────────────────────
        trust_resp = (
            supabase_admin
            .table("users")
            .select("trust_tier, trust_points, full_name, email, avatar_url")
            .eq("id", uid)
            .single()
            .execute()
        )
        trust_info = trust_resp.data or {}

        return {
            "summary": {
                "cleanups_completed": cleanups_completed,
                "total_waste_kg": round(total_waste_kg, 2),
                "plastic_bottles_equivalent": plastic_bottles_equivalent,
                "co2_saved_kg": co2_saved_kg,
                "bags_collected": total_bags,
                "reports_submitted": total_reports_submitted,
            },
            "task_counts": tasks_by_status,
            "trust": {
                "tier": trust_info.get("trust_tier", "bronze"),
                "points": trust_info.get("trust_points", 0),
            },
            "timeline": timeline,
            "recent_cleanups": completed_tasks[:10],
            "impact_entries": impact_entries[:20],
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"reporter_impact error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch impact data")


@router.get("")
async def platform_impact():
    """
    Public endpoint: cumulative platform-wide impact stats.
    """
    try:
        # Count completed cleanup tasks
        tasks_resp = (
            supabase_admin
            .table("cleanup_tasks")
            .select("id", count="exact")
            .eq("status", "completed")
            .execute()
        )
        total_cleanups = tasks_resp.count or 0

        # Sum waste from impact_log
        impact_resp = (
            supabase_admin
            .table("impact_log")
            .select("waste_kg")
            .execute()
        )
        total_waste_kg = sum(
            (e.get("waste_kg") or 0) for e in (impact_resp.data or [])
        )

        # Total approved reports
        reports_resp = (
            supabase_admin
            .table("reports")
            .select("id", count="exact")
            .eq("status", "verified")
            .execute()
        )
        total_reports = reports_resp.count or 0

        return {
            "total_cleanups_completed": total_cleanups,
            "total_waste_kg": round(total_waste_kg, 2),
            "plastic_bottles_equivalent": round(total_waste_kg / 0.025) if total_waste_kg else 0,
            "co2_saved_kg": round(total_waste_kg * 6, 2) if total_waste_kg else 0,
            "total_reports_approved": total_reports,
        }

    except Exception as e:
        logger.error(f"platform_impact error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch platform impact")
