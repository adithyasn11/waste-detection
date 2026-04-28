from fastapi import APIRouter, HTTPException, Query
from app.supabase_client import supabase

router = APIRouter(prefix="/map", tags=["Map"])

@router.get("/pins")
async def get_map_pins(limit: int = Query(default=500, le=1000)):
    try:
        if not supabase:
            raise HTTPException(status_code=500, detail="Database connection not configured")

        # Some deployments have map_pins.address, some do not.
        # Try richer select first, then fall back to legacy schema.
        try:
            res = (
                supabase.table("map_pins")
                .select("id, report_id, latitude, longitude, severity, primary_class, thumbnail_url, total_objects, address")
                .not_.is_("latitude", "null")
                .not_.is_("longitude", "null")
                .order("created_at", desc=True)
                .limit(limit)
                .execute()
            )
        except Exception:
            res = (
                supabase.table("map_pins")
                .select("id, report_id, latitude, longitude, severity, primary_class, thumbnail_url, total_objects")
                .not_.is_("latitude", "null")
                .not_.is_("longitude", "null")
                .order("created_at", desc=True)
                .limit(limit)
                .execute()
            )

        pins = res.data if res.data else []
        existing_report_ids = {p.get("report_id") for p in pins if p.get("report_id")}

        # Fallback: include approved reports without a map_pins row so new reports still appear on map.
        try:
            reports_res = (
                supabase.table("reports")
                .select("id, latitude, longitude, severity, image_url, address")
                .eq("status", "approved")
                .not_.is_("latitude", "null")
                .not_.is_("longitude", "null")
                .order("created_at", desc=True)
                .limit(limit)
                .execute()
            )

            if reports_res.data:
                for report in reports_res.data:
                    report_id = report.get("id")
                    if report_id in existing_report_ids:
                        continue
                    pins.append({
                        "id": f"report-{report_id}",
                        "report_id": report_id,
                        "latitude": report.get("latitude"),
                        "longitude": report.get("longitude"),
                        "severity": report.get("severity") or "medium",
                        "primary_class": None,
                        "thumbnail_url": report.get("image_url"),
                        "total_objects": 0,
                        "address": report.get("address"),
                    })
        except Exception:
            # Non-fatal fallback query failure
            pass

        return {
            "status": "success",
            "count": len(pins),
            "pins": pins,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
