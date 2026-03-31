# TODO: Implement in Phase 8 — Advanced Capabilities
#
# Responsibilities:
#   - On report submit: check if a similar report exists within 50 m (PostGIS)
#   - Secondary check: image hash similarity (optional)
#   - If potential duplicate found: set duplicate_of + duplicate_reviewed=false
#   - Expose merge logic used by /admin/duplicates/{id}/merge
#
# Key function:
#   async def check_duplicate(report_id: str, lat: float, lng: float) -> str | None
#   Returns: the ID of a potential duplicate report, or None
