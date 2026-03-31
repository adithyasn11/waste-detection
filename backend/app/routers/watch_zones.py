# TODO: Implement in Phase 8 — Advanced Capabilities
# Endpoints:
#   GET    /watch-zones             — Own watch zones
#   POST   /watch-zones             — Create zone (GeoJSON polygon + name)
#   PUT    /watch-zones/{id}        — Edit zone polygon or name
#   DELETE /watch-zones/{id}        — Delete watch zone

from fastapi import APIRouter

router = APIRouter(prefix="/watch-zones", tags=["Watch Zones"])
