# TODO: Implement in Phase 5 — Automated Workflows
#
# Responsibilities:
#   - Insert rows into the notifications table
#   - Supabase Realtime delivers them to clients automatically via postgres_changes
#
# Notification types:
#   report_approved | report_rejected | cleanup_assigned | cleanup_completed
#   hotspot_alert   | model_updated   | system_announcement | feedback_received
#
# Key function:
#   async def send_notification(
#       user_id: str,
#       type: str,
#       title: str,
#       message: str,
#       entity_type: str | None = None,
#       entity_id: str | None = None,
#   ) -> None
