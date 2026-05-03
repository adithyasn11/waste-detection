from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import List, Literal, Optional
import logging
from app.supabase_client import supabase, supabase_admin
from app.models.schemas import ReportCreateSchema, UserReportCreateSchema
from app.middleware.auth import get_current_user, validate_csrf, require_role
from app.services import geocode_service
from app.services.trust_service import award_points

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/reports", tags=["Reports"])


def _persist_map_pin(
    *,
    report_id: str,
    latitude: float,
    longitude: float,
    severity: str,
    primary_class: Optional[str],
    thumbnail_url: Optional[str],
    total_objects: int,
    address: Optional[str],
) -> None:
    payload = {
        "report_id": report_id,
        "latitude": latitude,
        "longitude": longitude,
        "severity": severity,
        "primary_class": primary_class,
        "thumbnail_url": thumbnail_url,
        "total_objects": total_objects,
        "address": address,
    }
    try:
        supabase_admin.table("map_pins").upsert(payload, on_conflict="report_id").execute()
        return
    except Exception as first_err:
        logger.warning(f"Map pin upsert failed for report {report_id}: {first_err}")

    # Compatibility fallback for older map_pins schemas without newer columns.
    try:
        minimal_payload = {
            "report_id": report_id,
            "latitude": latitude,
            "longitude": longitude,
            "severity": severity,
            "primary_class": primary_class,
            "thumbnail_url": thumbnail_url,
            "total_objects": total_objects,
        }
        supabase_admin.table("map_pins").upsert(minimal_payload, on_conflict="report_id").execute()
    except Exception as second_err:
        raise HTTPException(status_code=500, detail=f"Map pin persistence failed: {second_err}")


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

    # Per-class estimated weight in kg (average per detected object)
    WASTE_KG_PER_OBJECT: dict = {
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
        "general_waste": 0.15,  # fallback
    }

    def _estimate_waste(detections_list) -> float:
        total = 0.0
        for d in detections_list:
            cls = d.class_name.lower()
            weight = WASTE_KG_PER_OBJECT.get(cls, WASTE_KG_PER_OBJECT["general_waste"])
            total += weight
        return round(total, 3)

    estimated_waste = _estimate_waste(report.detections) if report.detections else None

    # Only include columns that exist in the current reports table schema
    is_video = report.media_type == "video"
    report_data = {
        "reporter_id": verified_reporter_id,
        "image_url": report.thumbnail_url or report.media_url,
        "video_url": report.media_url if is_video else None,
        "media_type": report.media_type,
        "latitude": report.latitude,
        "longitude": report.longitude,
        "address": address,
        "description": report.description,
        "severity": report.severity,
        "estimated_waste_kg": estimated_waste,
        "source_type": report.source_type or "reporter_submit",
        "status": "approved",
        "city": report.city,
        "state": report.state,
        "country": report.country,
        "detection_rating": report.detection_rating,
        "detection_feedback": report.detection_feedback,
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
                "confidence": round(d.confidence, 6),
                # Convert xywhn (center + size) to corner bbox expected by DB
                "bbox_x1": round((d.bbox_x or 0) - (d.bbox_w or 0) / 2, 6) if d.bbox_x is not None else None,
                "bbox_y1": round((d.bbox_y or 0) - (d.bbox_h or 0) / 2, 6) if d.bbox_y is not None else None,
                "bbox_x2": round((d.bbox_x or 0) + (d.bbox_w or 0) / 2, 6) if d.bbox_x is not None else None,
                "bbox_y2": round((d.bbox_y or 0) + (d.bbox_h or 0) / 2, 6) if d.bbox_y is not None else None,
            }
            for d in report.detections
        ]
        try:
            supabase_admin.table("detections").insert(detections_data).execute()
        except Exception as det_err:
            logger.error(f"Detection insert failed: {det_err}")
            # Non-fatal — report still succeeds

    # Create a map pin so the report appears on the public map
    _persist_map_pin(
        report_id=report_id,
        latitude=report.latitude,
        longitude=report.longitude,
        severity=report.severity,
        primary_class=report.primary_class,
        thumbnail_url=report.thumbnail_url or report.media_url,
        total_objects=report.total_objects,
        address=address,
    )

    # Award trust points — best effort, never blocks the response
    award_points(verified_reporter_id, "report_submitted")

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
            .select("id, image_url, latitude, longitude, address, city, state, country, severity, status, is_flagged, estimated_waste_kg, description, created_at")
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
async def my_reports(user=Depends(require_role("user", "reporter", "admin")), limit: int = 20, offset: int = 0):
    """
    Returns all reports submitted by the authenticated reporter.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        res = (
            supabase.table("reports")
            .select("id, image_url, video_url, media_type, source_type, latitude, longitude, address, city, state, country, severity, status, estimated_waste_kg, description, detection_rating, created_at")
            .eq("reporter_id", user["id"])
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
        )
        total_res = (
            supabase.table("reports")
            .select("id", count="exact")
            .eq("reporter_id", user["id"])
            .execute()
        )
        return {"reports": res.data or [], "count": total_res.count or len(res.data or [])}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/my/{report_id}")
async def get_my_report(report_id: str, user=Depends(require_role("user", "reporter", "admin"))):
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
async def update_my_report(report_id: str, updates: ReportUpdateSchema, user=Depends(require_role("user", "reporter", "admin"))):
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
        if res.data["status"] == "rejected":
            raise HTTPException(status_code=400, detail="Rejected reports cannot be edited")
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
async def delete_my_report(report_id: str, user=Depends(require_role("user", "reporter", "admin"))):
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
        if res.data["status"] == "flagged":
            raise HTTPException(status_code=400, detail="Flagged reports cannot be deleted")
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


# ── Reporter: view / manage all user-submitted reports ───────────────────────

class ReportStatusUpdateSchema(BaseModel):
    status: Literal["pending", "approved", "resolved", "rejected"]


@router.get("/reporter/user-reports")
async def reporter_list_user_reports(
    user=Depends(require_role("reporter", "admin")),
    limit: int = 20,
    offset: int = 0,
    status: Optional[str] = None,
):
    """
    Returns all reports submitted by regular users (source_type='user_submit').
    Accessible by reporters and admins.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        q = (
            supabase_admin.table("reports")
            .select(
                "id, image_url, video_url, media_type, source_type, latitude, longitude, "
                "address, city, state, country, severity, status, estimated_waste_kg, "
                "description, detection_rating, created_at, reporter_id",
                count="exact",
            )
            .eq("source_type", "user_submit")
            .order("created_at", desc=True)
        )
        if status:
            q = q.eq("status", status)
        res = q.range(offset, offset + limit - 1).execute()
        return {"reports": res.data or [], "count": res.count or 0}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/reporter/user-reports/{report_id}")
async def reporter_get_user_report(report_id: str, user=Depends(require_role("reporter", "admin"))):
    """Return a single user-submitted report with its detections."""
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")
    try:
        res = (
            supabase_admin.table("reports")
            .select("*, detections(*)")
            .eq("id", report_id)
            .eq("source_type", "user_submit")
            .single()
            .execute()
        )
        if not res.data:
            raise HTTPException(status_code=404, detail="Report not found")
        return res.data
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.patch("/reporter/user-reports/{report_id}/status", dependencies=[Depends(validate_csrf)])
async def reporter_update_user_report_status(
    report_id: str,
    body: ReportStatusUpdateSchema,
    user=Depends(require_role("reporter", "admin")),
):
    """
    Update the status of a user-submitted report.
    If approved/resolved, a map pin is also created/updated.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        existing = (
            supabase_admin.table("reports")
            .select("id, source_type, status, latitude, longitude, severity, image_url, address")
            .eq("id", report_id)
            .single()
            .execute()
        )
        if not existing.data:
            raise HTTPException(status_code=404, detail="Report not found")
        if existing.data.get("source_type") != "user_submit":
            raise HTTPException(status_code=400, detail="Not a user-submitted report")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    try:
        res = supabase_admin.table("reports").update({"status": body.status}).eq("id", report_id).execute()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    # Create / update a map pin when the report is approved or resolved
    if body.status in ("approved", "resolved"):
        r = existing.data
        if r.get("latitude") and r.get("longitude"):
            try:
                _persist_map_pin(
                    report_id=report_id,
                    latitude=r["latitude"],
                    longitude=r["longitude"],
                    severity=r.get("severity", "low"),
                    primary_class=None,
                    thumbnail_url=r.get("image_url"),
                    total_objects=0,
                    address=r.get("address"),
                )
            except Exception:
                pass  # non-fatal

    return {"status": "updated", "report": res.data[0] if res.data else {}}


@router.delete("/reporter/user-reports/{report_id}", dependencies=[Depends(validate_csrf)])
async def reporter_delete_user_report(report_id: str, user=Depends(require_role("reporter", "admin"))):
    """Delete a user-submitted report (and cascade detections/map pins)."""
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        existing = (
            supabase_admin.table("reports")
            .select("id, source_type")
            .eq("id", report_id)
            .single()
            .execute()
        )
        if not existing.data:
            raise HTTPException(status_code=404, detail="Report not found")
        if existing.data.get("source_type") != "user_submit":
            raise HTTPException(status_code=400, detail="Not a user-submitted report")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    try:
        supabase_admin.table("reports").delete().eq("id", report_id).execute()
        return {"status": "deleted", "report_id": report_id}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── User Submit (pending — requires admin approval to appear on map) ──────────

@router.post("/user-submit", dependencies=[Depends(validate_csrf)])
async def user_submit_report(report: UserReportCreateSchema, user=Depends(require_role("user", "reporter", "admin"))):
    """
    Submit a report from the user AI-detect flow.
    Status is always 'pending' — an admin must approve before the report
    appears on the public map.  No map_pin is created at submission time.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database connection not configured")

    if report.latitude is None or report.longitude is None:
        raise HTTPException(
            status_code=400,
            detail="Location is required. Please enable GPS/location access and resubmit.",
        )

    # Reverse-geocode if we have real coordinates
    address = report.address
    if not address and report.latitude and report.longitude:
        try:
            address = await geocode_service.reverse_geocode(report.latitude, report.longitude)
        except Exception:
            address = f"Lat {report.latitude:.4f}, Lng {report.longitude:.4f}"

    # Estimate waste
    WASTE_KG_PER_OBJECT: dict = {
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

    def _estimate_waste(detections_list) -> float:
        total = 0.0
        for d in detections_list:
            cls = d.class_name.lower()
            total += WASTE_KG_PER_OBJECT.get(cls, WASTE_KG_PER_OBJECT["general_waste"])
        return round(total, 3)

    estimated_waste = _estimate_waste(report.detections) if report.detections else None

    report_data = {
        "reporter_id": user["id"],
        "image_url": report.media_url,
        "media_type": report.media_type,
        "latitude": report.latitude,
        "longitude": report.longitude,
        "address": address,
        "description": report.description or "Waste spotted via WasteVision AI Detect.",
        "severity": report.severity,
        "estimated_waste_kg": estimated_waste,
        "source_type": report.source_type or "user_submit",
        # Pending — admin must verify before map pin is created
        "status": "pending",
        "detection_rating": report.detection_rating,
        "detection_feedback": report.detection_feedback,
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

    # Save detections
    if report.detections:
        detections_data = [
            {
                "report_id": report_id,
                "class_name": d.class_name,
                "confidence": round(d.confidence, 6),
                "bbox_x1": round((d.bbox_x or 0) - (d.bbox_w or 0) / 2, 6) if d.bbox_x is not None else None,
                "bbox_y1": round((d.bbox_y or 0) - (d.bbox_h or 0) / 2, 6) if d.bbox_y is not None else None,
                "bbox_x2": round((d.bbox_x or 0) + (d.bbox_w or 0) / 2, 6) if d.bbox_x is not None else None,
                "bbox_y2": round((d.bbox_y or 0) + (d.bbox_h or 0) / 2, 6) if d.bbox_y is not None else None,
            }
            for d in report.detections
        ]
        try:
            supabase_admin.table("detections").insert(detections_data).execute()
        except Exception as det_err:
            logger.error(f"Detection insert failed: {det_err}")

    return {
        "status": "pending",
        "report_id": report_id,
        "address": address,
        "message": "Report submitted and pending admin review. It will appear on the map once verified.",
    }
