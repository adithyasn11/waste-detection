# TODO: Implement in Phase 5 — Automated Workflows
# Endpoints:
#   GET /cleanup                    — Public list of active cleanup requests
#   GET /cleanup/my                 — Reporter's assigned cleanup jobs
#   PUT /cleanup/{id}/accept        — Reporter accepts assignment
#   PUT /cleanup/{id}/complete      — Reporter marks complete (+ photo)

from fastapi import APIRouter

router = APIRouter(prefix="/cleanup", tags=["Cleanup"])
