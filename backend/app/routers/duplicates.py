# TODO: Implement in Phase 8 — Advanced Capabilities
# Note: Admin-facing duplicate endpoints live in admin.py
# Reporter endpoint:
#   PUT /reports/{id}/flag-duplicate   — Reporter flags a report as a duplicate

from fastapi import APIRouter

router = APIRouter(tags=["Duplicates"])
