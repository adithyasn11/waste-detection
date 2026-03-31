from fastapi import APIRouter, HTTPException, Depends
from app.supabase_client import supabase
from app.models.schemas import ReportCreateSchema
from app.middleware.auth import get_current_user

router = APIRouter(prefix="/reports", tags=["Reports"])

@router.post("/submit")
async def submit_report(report: ReportCreateSchema, user=Depends(get_current_user)):
    try:
        if not supabase:
            raise HTTPException(status_code=500, detail="Database connection not configured")
            
        location_point = f"POINT({report.longitude} {report.latitude})"
        
        # Override reporter_id from payload with actual verified JWT user ID
        verified_reporter_id = user.id
        
        report_data = {
            "reporter_id": verified_reporter_id,
            "media_url": report.media_url,
            "thumbnail_url": report.thumbnail_url,
            "media_type": report.media_type,
            "original_filename": report.original_filename,
            "file_size_bytes": report.file_size_bytes,
            "latitude": report.latitude,
            "longitude": report.longitude,
            "address": report.address,
            "location": location_point,
            "description": report.description,
            "severity": report.severity,
            "tags": report.tags,
            "total_objects": report.total_objects,
            "primary_class": report.primary_class,
            "avg_confidence": report.avg_confidence,
            "status": "pending"
        }
        
        # 1. Insert Report
        res = supabase.table("reports").insert(report_data).execute()
        
        if not res.data:
            raise HTTPException(status_code=500, detail="Failed to persist report into DB")
            
        report_id = res.data[0]["id"]
        
        # 2. Insert Detections
        if report.detections:
            detections_data = []
            for d in report.detections:
                detections_data.append({
                    "report_id": report_id,
                    "class_name": d.class_name,
                    "confidence": d.confidence,
                    "bbox_x": d.bbox_x,
                    "bbox_y": d.bbox_y,
                    "bbox_w": d.bbox_w,
                    "bbox_h": d.bbox_h
                })
            
            supabase.table("detections").insert(detections_data).execute()

        return {
            "status": "success", 
            "report_id": report_id, 
            "message": "Report successfully merged with AI detection engine and confirmed in Database"
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
