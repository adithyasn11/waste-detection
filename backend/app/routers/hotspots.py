# TODO: Implement in Phase 5 — Automated Workflows
# Endpoints:
#   GET /hotspots           — Paginated public hotspot list
#   GET /hotspots/{id}      — Hotspot detail + linked reports

from fastapi import APIRouter

router = APIRouter(prefix="/hotspots", tags=["Hotspots"])
