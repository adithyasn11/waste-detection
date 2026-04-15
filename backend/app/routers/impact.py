from fastapi import APIRouter, HTTPException, Depends
from app.supabase_client import supabase_admin
from app.middleware.auth import require_role
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/impact", tags=["Impact"])


@router.get("/me")
async def reporter_impact(user=Depends(require_role("reporter", "admin"))):
    """
    Reporter impact, scoped strictly to this reporter's own data:
      - reports they submitted
      - cleanup tasks they created
      - campaigns they created
    Waste/CO₂ calculations follow the same hierarchy used by admin analytics.
    """
    from collections import defaultdict
    from datetime import date

    try:
        uid = user["id"] if isinstance(user, dict) else user.id
        approved_like_statuses = {"approved", "verified", "in_progress", "cleaned", "completed"}

        def _safe_float(value) -> float:
            try:
                return float(value or 0)
            except (TypeError, ValueError):
                return 0.0

        waste_kg_per_object: dict[str, float] = {
            "plastic_bottle": 0.025,
            "plastic_bag": 0.008,
            "glass_bottle": 0.35,
            "can": 0.015,
            "cardboard": 0.20,
            "paper": 0.05,
            "styrofoam": 0.03,
            "tyre": 4.5,
            "battery": 0.20,
            "e_waste": 0.50,
            "general_waste": 0.15,
        }

        def _estimate_waste_from_classes(classes: dict) -> float:
            total = 0.0
            for cls, count in classes.items():
                try:
                    qty = int(float(count or 0))
                except (TypeError, ValueError):
                    qty = 0
                if qty <= 0:
                    continue
                total += qty * waste_kg_per_object.get(cls, waste_kg_per_object["general_waste"])
            return round(total, 3)

        # ── Reports submitted by this reporter ────────────────────────────────
        try:
            own_reports_resp = (
                supabase_admin
                .table("reports")
                .select("id, reporter_id, status, severity, is_flagged, created_at, estimated_waste_kg, address, latitude, longitude, campaign_id")
                .eq("reporter_id", uid)
                .execute()
            )
        except Exception:
            own_reports_resp = (
                supabase_admin
                .table("reports")
                .select("id, reporter_id, status, severity, is_flagged, created_at, estimated_waste_kg, address, latitude, longitude")
                .eq("reporter_id", uid)
                .execute()
            )
        own_reports = own_reports_resp.data or []

        # ── Campaigns created by this reporter ────────────────────────────────
        campaigns_resp = (
            supabase_admin
            .table("cleanup_campaigns")
            .select("id, status, created_at")
            .eq("created_by", uid)
            .execute()
        )
        campaigns = campaigns_resp.data or []
        campaign_ids = [c["id"] for c in campaigns if c.get("id")]

        campaign_status_counts: dict = defaultdict(int)
        for c in campaigns:
            st = (c.get("status") or "").strip().lower() or "unknown"
            campaign_status_counts[st] += 1

        # Include reports under reporter-owned campaigns (campaign scope)
        campaign_reports = []
        if campaign_ids:
            try:
                campaign_reports_resp = (
                    supabase_admin
                    .table("reports")
                    .select("id, reporter_id, status, severity, is_flagged, created_at, estimated_waste_kg, address, latitude, longitude, campaign_id")
                    .in_("campaign_id", campaign_ids)
                    .execute()
                )
                campaign_reports = campaign_reports_resp.data or []
            except Exception:
                campaign_reports = []

        scoped_reports_by_id: dict[str, dict] = {}
        for r in own_reports + campaign_reports:
            rid = r.get("id")
            if rid:
                scoped_reports_by_id[rid] = r

        scoped_report_ids = set(scoped_reports_by_id.keys())
        total_reports_submitted = len(own_reports)

        # Report-level waste aggregates
        report_estimated_waste_by_id: dict[str, float] = {}
        approved_reports_waste_kg = 0.0
        approved_like_report_ids = set()
        for r in scoped_reports_by_id.values():
            rid = r.get("id")
            st_raw = (r.get("status") or "").strip().lower()
            st = st_raw or ("flagged" if r.get("is_flagged") else "unknown")
            est = _safe_float(r.get("estimated_waste_kg"))
            if rid and est > 0:
                report_estimated_waste_by_id[rid] = est
            if rid and st in approved_like_statuses:
                approved_like_report_ids.add(rid)
                approved_reports_waste_kg += est

        # Detection class breakdown with map-pin fallback (same admin approach)
        class_counts_for_waste: dict = defaultdict(int)
        reports_with_detection_rows = set()
        if scoped_report_ids:
            det_resp = (
                supabase_admin
                .table("detections")
                .select("report_id, class_name")
                .in_("report_id", list(scoped_report_ids))
                .execute()
            )
            for d in (det_resp.data or []):
                rid = d.get("report_id")
                if not rid:
                    continue
                reports_with_detection_rows.add(rid)
                cls = (d.get("class_name") or "").strip().lower() or "unknown"
                if rid in approved_like_report_ids:
                    class_counts_for_waste[cls] += 1

            missing_detection_reports = scoped_report_ids - reports_with_detection_rows
            if missing_detection_reports:
                pins_resp = (
                    supabase_admin
                    .table("map_pins")
                    .select("report_id, primary_class, total_objects")
                    .in_("report_id", list(missing_detection_reports))
                    .execute()
                )
                for p in (pins_resp.data or []):
                    try:
                        obj_count = int(float(p.get("total_objects") or 0))
                    except (TypeError, ValueError):
                        obj_count = 0
                    if obj_count <= 0:
                        continue
                    rid = p.get("report_id")
                    cls = (p.get("primary_class") or "").strip().lower() or "unknown"
                    if rid in approved_like_report_ids:
                        class_counts_for_waste[cls] += obj_count

        detection_estimated_waste_kg = _estimate_waste_from_classes(class_counts_for_waste)

        # ── Cleanup tasks tied to this reporter ────────────────────────────────
        cleanup_select_candidates = [
            (
                "id, created_by, submitted_by, confirmed_by, report_id, "
                "status, priority, title, address, completed_at, confirmed_at, submitted_at, created_at"
            ),
            (
                "id, created_by, report_id, status, priority, title, address, completed_at, confirmed_at, created_at"
            ),
            "id, status, priority, title, address, completed_at, created_at",
        ]
        scoped_cleanups_by_id: dict[str, dict] = {}

        def _append_cleanups(rows):
            for c in (rows or []):
                cid = c.get("id")
                if cid:
                    scoped_cleanups_by_id[cid] = c

        def _fetch_cleanups_by_field(field: str) -> list[dict]:
            for select_clause in cleanup_select_candidates:
                try:
                    resp = (
                        supabase_admin
                        .table("cleanup_tasks")
                        .select(select_clause)
                        .eq(field, uid)
                        .execute()
                    )
                    return resp.data or []
                except Exception:
                    continue
            return []

        for field in ("created_by", "submitted_by", "assigned_to", "confirmed_by"):
            _append_cleanups(_fetch_cleanups_by_field(field))

        if campaign_ids:
            for select_clause in cleanup_select_candidates:
                try:
                    campaign_cleanups_resp = (
                        supabase_admin
                        .table("cleanup_tasks")
                        .select(select_clause)
                        .in_("campaign_id", campaign_ids)
                        .execute()
                    )
                    _append_cleanups(campaign_cleanups_resp.data)
                    break
                except Exception:
                    continue

        scoped_cleanups = list(scoped_cleanups_by_id.values())

        task_counts: dict[str, int] = defaultdict(int)
        completed_cleanups = []
        completed_cleanup_report_ids = set()
        for c in scoped_cleanups:
            st = (c.get("status") or "").strip().lower() or "unknown"
            task_counts[st] += 1
            if st in {"completed", "cleaned", "done"}:
                completed_cleanups.append(c)
                rid = c.get("report_id")
                if rid:
                    completed_cleanup_report_ids.add(rid)

        # Keep legacy keys used by current frontend labels.
        task_counts["assigned"] = task_counts.get("assigned", task_counts.get("open", 0))
        task_counts["in_progress"] = task_counts.get("in_progress", task_counts.get("proof_submitted", 0))

        # ── Impact logs (own + campaign-owned scope) ───────────────────────────
        impact_entries_by_id: dict[str, dict] = {}
        own_impact_resp = (
            supabase_admin
            .table("impact_log")
            .select("id, waste_kg, bags_collected, logged_at, reporter_id, campaign_id")
            .eq("reporter_id", uid)
            .order("logged_at", desc=True)
            .execute()
        )
        for e in (own_impact_resp.data or []):
            eid = e.get("id")
            if eid:
                impact_entries_by_id[eid] = e

        if campaign_ids:
            try:
                camp_impact_resp = (
                    supabase_admin
                    .table("impact_log")
                    .select("id, waste_kg, bags_collected, logged_at, reporter_id, campaign_id")
                    .in_("campaign_id", campaign_ids)
                    .order("logged_at", desc=True)
                    .execute()
                )
                for e in (camp_impact_resp.data or []):
                    eid = e.get("id")
                    if eid:
                        impact_entries_by_id[eid] = e
            except Exception:
                pass

        impact_entries = list(impact_entries_by_id.values())

        impact_waste_kg = sum(_safe_float(e.get("waste_kg")) for e in impact_entries)
        total_bags = int(sum(_safe_float(e.get("bags_collected")) for e in impact_entries))
        cleanup_linked_waste_kg = sum(
            report_estimated_waste_by_id.get(rid, 0.0) for rid in completed_cleanup_report_ids
        )

        # Same hierarchy as admin analytics.
        if impact_waste_kg > 0:
            final_waste_kg = impact_waste_kg
            waste_data_source = "impact_log"
        elif cleanup_linked_waste_kg > 0:
            final_waste_kg = cleanup_linked_waste_kg
            waste_data_source = "completed_cleanup_reports"
        elif approved_reports_waste_kg > 0:
            final_waste_kg = approved_reports_waste_kg
            waste_data_source = "approved_report_estimates"
        elif detection_estimated_waste_kg > 0:
            final_waste_kg = detection_estimated_waste_kg
            waste_data_source = "approved_detection_estimates"
        else:
            final_waste_kg = 0.0
            waste_data_source = "none"

        # Admin-equivalent conversions.
        cleanups_completed = len(completed_cleanups)
        plastic_bottles_equivalent = int(final_waste_kg / 0.025) if final_waste_kg > 0 else 0
        co2_saved_kg = round(final_waste_kg * 2.5, 2)

        # ── Timeline (last 12 months) ──────────────────────────────────────────
        monthly_cleanups: dict = defaultdict(int)
        monthly_waste: dict = defaultdict(float)

        def _completion_ts(task: dict) -> str:
            return (
                task.get("completed_at")
                or task.get("confirmed_at")
                or task.get("submitted_at")
                or task.get("created_at")
                or ""
            )

        for c in completed_cleanups:
            ts = _completion_ts(c)
            month = (ts or "")[:7]
            if month:
                monthly_cleanups[month] += 1

        if impact_waste_kg > 0:
            for e in impact_entries:
                month = (e.get("logged_at") or "")[:7]
                if month:
                    monthly_waste[month] += _safe_float(e.get("waste_kg"))
        elif cleanup_linked_waste_kg > 0:
            for c in completed_cleanups:
                ts = _completion_ts(c)
                month = (ts or "")[:7]
                rid = c.get("report_id")
                if month and rid:
                    monthly_waste[month] += report_estimated_waste_by_id.get(rid, 0.0)
        elif approved_reports_waste_kg > 0:
            for r in scoped_reports_by_id.values():
                rid = r.get("id")
                st_raw = (r.get("status") or "").strip().lower()
                st = st_raw or ("flagged" if r.get("is_flagged") else "unknown")
                if rid and st in approved_like_statuses:
                    month = (r.get("created_at") or "")[:7]
                    if month:
                        monthly_waste[month] += _safe_float(r.get("estimated_waste_kg"))

        today = date.today()
        timeline = []
        for i in range(11, -1, -1):
            month_offset = today.month - i - 1
            year = today.year + month_offset // 12
            month_num = month_offset % 12 + 1
            key = f"{year:04d}-{month_num:02d}"
            timeline.append({
                "month": key,
                "cleanups": monthly_cleanups.get(key, 0),
                "waste_kg": round(monthly_waste.get(key, 0.0), 2),
            })

        # ── Recent completed cleanups ──────────────────────────────────────────
        def _sort_key(task: dict) -> str:
            return _completion_ts(task)

        recent_cleanups = []
        for c in sorted(completed_cleanups, key=_sort_key, reverse=True)[:10]:
            report = scoped_reports_by_id.get(c.get("report_id"))
            recent_cleanups.append({
                "id": c.get("id"),
                "completed_at": _completion_ts(c),
                "priority": c.get("priority") or "medium",
                "reports": {
                    "address": report.get("address") if report else c.get("address"),
                    "severity": (report.get("severity") or "unknown") if report else "unknown",
                    "estimated_waste_kg": _safe_float(report.get("estimated_waste_kg")) if report else None,
                } if (report or c.get("address")) else None,
            })

        # ── Trust info ──────────────────────────────────────────────────────────
        trust_resp = (
            supabase_admin
            .table("users")
            .select("trust_tier, trust_points")
            .eq("id", uid)
            .single()
            .execute()
        )
        trust_info = trust_resp.data or {}

        return {
            "summary": {
                "cleanups_completed": cleanups_completed,
                "total_waste_kg": round(final_waste_kg, 2),
                "plastic_bottles_equivalent": plastic_bottles_equivalent,
                "co2_saved_kg": co2_saved_kg,
                "bags_collected": total_bags,
                "reports_submitted": total_reports_submitted,
                "total_campaigns": len(campaigns),
                "active_campaigns": campaign_status_counts.get("active", 0),
                "waste_data_source": waste_data_source,
            },
            "task_counts": dict(task_counts),
            "trust": {
                "tier": trust_info.get("trust_tier", "bronze"),
                "points": trust_info.get("trust_points", 0),
            },
            "timeline": timeline,
            "recent_cleanups": recent_cleanups,
            "campaign_status_breakdown": dict(campaign_status_counts),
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
