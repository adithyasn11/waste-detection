# TODO: Implement in Phase 5 — Automated Workflows (admin) + Phase 7 (public)
# Endpoints:
#   GET  /models/public             — All registered model versions (public)
#   POST /admin/models              — Register a new model version  [Admin]
#   PUT  /admin/models/{id}/activate — Activate a model version     [Admin]
#   DELETE /admin/models/{id}       — Delete a model version record [Admin]

from fastapi import APIRouter

router = APIRouter(prefix="/models", tags=["Model Versions"])
