from fastapi import APIRouter, HTTPException, Query
from app.supabase_client import supabase

router = APIRouter(prefix="/map", tags=["Map"])

@router.get("/pins")
async def get_map_pins(limit: int = Query(default=500, le=1000)):
    try:
        if not supabase:
            raise HTTPException(status_code=500, detail="Database connection not configured")

        res = (
            supabase.table("map_pins")
            .select("id, latitude, longitude, severity, primary_class, thumbnail_url, total_objects")
            .not_.is_("latitude", "null")
            .not_.is_("longitude", "null")
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
        )

        return {
            "status": "success",
            "count": len(res.data) if res.data else 0,
            "pins": res.data if res.data else [],
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
