import logging
from typing import Optional

from app.supabase_client import supabase_admin

logger = logging.getLogger(__name__)


def send_notification(
    user_id: str,
    notif_type: str,
    title: str,
    message: str,
    entity_type: Optional[str] = None,
    entity_id: Optional[str] = None,
) -> bool:
    """
    Insert an in-app notification.

    The canonical migration defines notifications(user_id, title, message, is_read, created_at).
    Some deployments may have optional metadata columns (type/entity_type/entity_id), so we
    attempt a rich insert first and automatically fall back to the base schema.
    """
    if not supabase_admin:
        logger.error("send_notification failed: supabase_admin is not configured")
        return False

    safe_title = (title or "").strip() or "Notification"
    safe_message = (message or "").strip() or "You have a new notification."

    base_payload = {
        "user_id": user_id,
        "title": safe_title,
        "message": safe_message,
        "is_read": False,
    }

    rich_payload = dict(base_payload)
    if notif_type:
        rich_payload["type"] = notif_type
    if entity_type:
        rich_payload["entity_type"] = entity_type
    if entity_id:
        rich_payload["entity_id"] = entity_id

    last_error: Optional[Exception] = None
    for payload in (rich_payload, base_payload):
        try:
            supabase_admin.table("notifications").insert(payload).execute()
            return True
        except Exception as exc:
            last_error = exc

    logger.warning("send_notification failed for user %s: %s", user_id, last_error)
    return False
