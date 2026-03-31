# TODO: Implement in Phase 8 — Advanced Capabilities
#
# Responsibilities:
#   - On new report approval: check all active watch zones using PostGIS ST_Within
#   - For each matching zone: fire notification to the zone owner
#   - On new hotspot creation: same containment check
#
# Key function:
#   async def check_watch_zones(lat: float, lng: float, event_type: str, entity_id: str) -> None
