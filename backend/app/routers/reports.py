from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import List, Literal, Optional
from app.supabase_client import supabase, supabase_admin
from app.models.schemas import ReportCreateSchema
from app.middleware.auth import get_current_user, validate_csrf, require_role
from app.services import geocode_service

router = APIRouter(prefix="/reports", tags=["Reports"])


# ── Submit / Create ───────────────────────────────────────────────────────────

@router.post("/submit", dependencies=[Depends(validate_csrf)])
async def submit_report(report: ReportCreateSchema, user=Depends(require_role("reporter", "admin"))):
    """
    Persist a full report (with AI detections) to the database.
    Automatically reverse-geocodes the coordinates to an address if none supplied.
    The reporter_id from the JWT overrides whatever the client sends.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database connection not configured")

    # Reverse-geocode if address not provided
    address = report.address
    if not address and report.latitude and report.longitude:
        try:
            address = await geocode_service.reverse_geocode(report.latitude, report.longitude)
        except Exception:
            address = f"Lat {report.latitude}, Lng {report.longitude}"

    location_point = f"POINT({report.longitude} {report.latitude})"
    verified_reporter_id = user["id"]

    report_data = {
        "reporter_id": verified_reporter_id,
        "media_url": report.media_url,
        "thumbnail_url": report.thumbnail_url,
        "media_type": report.media_type,
        "original_filename": report.original_filename,
        "file_size_bytes": report.file_size_bytes,
        "latitude": report.latitude,
        "longitude": report.longitude,
        "address": address,
        "location": location_point,
        "description": report.description,
        "severity": report.severity,
        "tags": report.tags,
        "total_objects": report.total_objects,
        "primary_class": report.primary_class,
        "avg_confidence": report.avg_confidence,
        "status": "pending",
        "source_type": report.source_type,
        "city": report.city,
        "state": report.state,
        "country": report.country,
    }

    try:
        res = supabase_admin.table("reports").insert(report_data).execute()
        if not res.data:
            raise HTTPException(status_code=500, detail="Failed to persist report into DB")
        report_id = res.data[0]["id"]
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    if report.detections:
        detections_data = [
            {
                "report_id": report_id,
                "class_name": d.class_name,
                "confidence": d.confidence,
                "bbox_x": d.bbox_x,
                "bbox_y": d.bbox_y,
                "bbox_w": d.bbox_w,
                "bbox_h": d.bbox_h,
            }
            for d in report.detections
        ]
        try:
            supabase_admin.table("detections").insert(detections_data).execute()
        except Exception:
            # Detections insert failure is non-fatal for MVP
            pass

    # Create a map pin so the report appears on the public map
    try:
        supabase_admin.table("map_pins").insert({
            "report_id": report_id,
            "latitude": report.latitude,
            "longitude": report.longitude,
            "severity": report.severity,
            "primary_class": report.primary_class,
            "thumbnail_url": report.thumbnail_url or report.media_url,
            "total_objects": report.total_objects,
        }).execute()
    except Exception:
        # Map pin failure is non-fatal
        pass

    return {
        "status": "success",
        "report_id": report_id,
        "address": address,
        "message": "Report successfully merged with AI detection engine and confirmed in Database",
    }


# ── Public list ───────────────────────────────────────────────────────────────

@router.get("/")
async def list_reports(limit: int = 20, offset: int = 0):
    """
    Returns the most recent approved reports (public, no auth required).
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        res = (
            supabase.table("reports")
            .select("id, media_url, thumbnail_url, latitude, longitude, address, city, state, country, severity, primary_class, avg_confidence, total_objects, status, source_type, is_flagged, estimated_waste_kg, area_covered, created_at")
            .eq("status", "approved")
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
        )
        return {"reports": res.data or [], "count": len(res.data or [])}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{report_id}")
async def get_report(report_id: str):
    """
    Returns a single approved report by ID (public).
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        res = supabase.table("reports").select("*, detections(*)").eq("id", report_id).single().execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Report not found")
        report = res.data
        if report.get("status") != "approved":
            raise HTTPException(status_code=404, detail="Report not found or not yet approved")
        return report
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Reporter's own reports ────────────────────────────────────────────────────

@router.get("/my/list")
async def my_reports(user=Depends(require_role("reporter", "admin")), limit: int = 20, offset: int = 0):
    """
    Returns all reports submitted by the authenticated reporter.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        res = (
            supabase.table("reports")
            .select("id, media_url, thumbnail_url, latitude, longitude, address, city, state, country, severity, primary_class, avg_confidence, total_objects, status, source_type, is_flagged, estimated_waste_kg, area_covered, created_at, description")
            .eq("reporter_id", user["id"])
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
        )
        return {"reports": res.data or [], "count": len(res.data or [])}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/my/{report_id}")
async def get_my_report(report_id: str, user=Depends(require_role("reporter", "admin"))):
    """
    Returns a single report owned by the authenticated user (including detections).
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        res = supabase.table("reports").select("*, detections(*)").eq("id", report_id).eq("reporter_id", user["id"]).single().execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Report not found")
        return res.data
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class ReportUpdateSchema(BaseModel):
    description: Optional[str] = None
    severity: Optional[Literal["low", "medium", "high", "critical"]] = None
    tags: Optional[List[str]] = None
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    country: Optional[str] = None
    source_type: Optional[str] = None


@router.put("/my/{report_id}", dependencies=[Depends(validate_csrf)])
async def update_my_report(report_id: str, updates: ReportUpdateSchema, user=Depends(require_role("reporter", "admin"))):
    """
    Update description/severity/tags of a report owned by the authenticated user.
    Only allowed if the report is still in 'pending' status.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    # Verify ownership and status
    try:
        res = supabase.table("reports").select("id, status, reporter_id").eq("id", report_id).eq("reporter_id", user["id"]).single().execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Report not found")
        if res.data["status"] != "pending":
            raise HTTPException(status_code=400, detail="Only pending reports can be edited")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    patch = {k: v for k, v in updates.model_dump().items() if v is not None}
    if not patch:
        raise HTTPException(status_code=400, detail="No fields to update")

    try:
        res = supabase_admin.table("reports").update(patch).eq("id", report_id).execute()
        return {"status": "updated", "report": res.data[0] if res.data else {}}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/my/{report_id}", dependencies=[Depends(validate_csrf)])
async def delete_my_report(report_id: str, user=Depends(require_role("reporter", "admin"))):
    """
    Delete a pending report owned by the authenticated user.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    # Verify ownership and status
    try:
        res = supabase.table("reports").select("id, status, reporter_id").eq("id", report_id).eq("reporter_id", user["id"]).single().execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Report not found")
        if res.data["status"] not in ("pending", "rejected"):
            raise HTTPException(status_code=400, detail="Only pending or rejected reports can be deleted")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    try:
        # detections and map_pins are deleted via ON DELETE CASCADE from reports FK
        supabase_admin.table("reports").delete().eq("id", report_id).execute()
        return {"status": "deleted", "report_id": report_id}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
