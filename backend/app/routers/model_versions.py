"""
Model Versions Router
=====================
Tracks YOLO model versions registered in the system.
Admin can register, activate, and delete model records.
The currently-active model is what YOLOService loads.
"""

from fastapi import APIRouter, HTTPException, Depends, Query
from pydantic import BaseModel
from typing import Optional
from app.supabase_client import supabase_admin
from app.middleware.auth import get_current_user, validate_csrf, require_role
from datetime import datetime, timezone
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/model-versions", tags=["Model Versions"])


class ModelRegister(BaseModel):
    version_name: str
    description: Optional[str] = None
    architecture: Optional[str] = "YOLOv8m"
    epochs_trained: Optional[int] = None
    imgsz: Optional[int] = 768
    mAP50: Optional[float] = None
    mAP5095: Optional[float] = None
    file_size_bytes: Optional[int] = None
    weights_path: Optional[str] = None


# ── Public / Reporter ──────────────────────────────────────────────────────────

@router.get("")
async def list_model_versions(
    limit: int = Query(default=20, ge=1, le=100),
    user: dict = Depends(get_current_user),
):
    """All registered model versions (any authenticated user)."""
    try:
        resp = (
            supabase_admin.table("model_versions")
            .select("*")
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
        )
        return {"models": resp.data or [], "count": len(resp.data or [])}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/active")
async def get_active_model(user: dict = Depends(get_current_user)):
    """Returns the currently active model version."""
    try:
        resp = (
            supabase_admin.table("model_versions")
            .select("*")
            .eq("is_active", True)
            .limit(1)
            .execute()
        )
        if not resp.data:
            raise HTTPException(status_code=404, detail="No active model found")
        return resp.data[0]
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Admin ──────────────────────────────────────────────────────────────────────

@router.post("", dependencies=[Depends(validate_csrf)])
async def register_model(body: ModelRegister, admin: dict = Depends(require_role("admin"))):
    """Register a new model version record."""
    try:
        resp = supabase_admin.table("model_versions").insert({
            "version_name": body.version_name,
            "description": body.description,
            "architecture": body.architecture,
            "epochs_trained": body.epochs_trained,
            "imgsz": body.imgsz,
            "mAP50": body.mAP50,
            "mAP5095": body.mAP5095,
            "file_size_bytes": body.file_size_bytes,
            "weights_path": body.weights_path,
            "is_active": False,
            "registered_by": admin["id"],
        }).execute()
        return resp.data[0]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{model_id}/activate", dependencies=[Depends(validate_csrf)])
async def activate_model(model_id: str, admin: dict = Depends(require_role("admin"))):
    """Set a model version as active (deactivates all others)."""
    try:
        # Deactivate all
        supabase_admin.table("model_versions").update({"is_active": False}).neq("id", "00000000-0000-0000-0000-000000000000").execute()
        # Activate the chosen one
        resp = supabase_admin.table("model_versions").update({
            "is_active": True,
            "activated_at": datetime.now(timezone.utc).isoformat(),
            "activated_by": admin["id"],
        }).eq("id", model_id).execute()
        if not resp.data:
            raise HTTPException(status_code=404, detail="Model version not found")
        return resp.data[0]
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{model_id}", dependencies=[Depends(validate_csrf)])
async def delete_model(model_id: str, admin: dict = Depends(require_role("admin"))):
    """Delete a model version record (cannot delete the active model)."""
    try:
        check = supabase_admin.table("model_versions").select("is_active").eq("id", model_id).single().execute()
        if not check.data:
            raise HTTPException(status_code=404, detail="Model version not found")
        if check.data.get("is_active"):
            raise HTTPException(status_code=400, detail="Cannot delete the currently active model")
        supabase_admin.table("model_versions").delete().eq("id", model_id).execute()
        return {"deleted": True, "model_id": model_id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
