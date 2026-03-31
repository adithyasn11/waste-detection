from fastapi import APIRouter, HTTPException
from app.supabase_client import supabase

router = APIRouter(prefix="/map", tags=["Map"])

@router.get("/pins")
async def get_map_pins():
    try:
        if not supabase:
            raise HTTPException(status_code=500, detail="Database connection not configured")
        
        # Fetch all map pins for the map view
        res = supabase.table("map_pins").select("id, latitude, longitude, severity, primary_class, thumbnail_url, total_objects").execute()
        
        return {
            "status": "success",
            "count": len(res.data) if res.data else 0,
            "pins": res.data if res.data else []
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
