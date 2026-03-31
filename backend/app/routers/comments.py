# TODO: Implement in Phase 7 — Community & Public Pages
# Endpoints:
#   GET    /reports/{id}/comments   — Comments on an approved report
#   POST   /reports/{id}/comments   — Post a comment (auth required)
#   DELETE /comments/{id}           — Delete own comment (auth required)

from fastapi import APIRouter

router = APIRouter(tags=["Comments"])
