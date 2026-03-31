# TODO: Implement in Phase 8 — Advanced Capabilities
# Endpoints:
#   GET /reporter/me/trust    — Own trust tier + points + badges [Reporter]
#   GET /reporter/me/badges   — Own earned badges                [Reporter]

from fastapi import APIRouter

router = APIRouter(prefix="/reporter", tags=["Trust"])
