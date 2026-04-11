"""
Trust tier management service.

Points awarded:
  +3  — every report submitted
  +5  — every cleanup task completed

Tier thresholds (cumulative points):
  bronze    0–9
  silver   10–29
  gold     30–99
  verified 100+
"""

from app.supabase_client import supabase_admin
import logging

logger = logging.getLogger(__name__)

POINTS = {
    "report_submitted": 3,
    "cleanup_completed": 5,
}

TIER_THRESHOLDS = [
    (100, "verified"),
    (30,  "gold"),
    (10,  "silver"),
    (0,   "bronze"),
]


def _tier_for_points(points: int) -> str:
    for threshold, tier in TIER_THRESHOLDS:
        if points >= threshold:
            return tier
    return "bronze"


def award_points(user_id: str, event: str) -> None:
    """
    Increment trust_points for a user by the amount for the given event,
    then recalculate and persist their trust_tier.

    event must be one of: 'report_submitted', 'cleanup_completed'

    Runs best-effort — never raises, so callers are never disrupted.
    """
    pts = POINTS.get(event)
    if pts is None:
        logger.warning(f"[trust] unknown event '{event}' for user {user_id}")
        return

    try:
        resp = (
            supabase_admin
            .table("users")
            .select("trust_points")
            .eq("id", user_id)
            .single()
            .execute()
        )
        if not resp.data:
            return

        current = resp.data.get("trust_points") or 0
        new_points = current + pts
        new_tier = _tier_for_points(new_points)

        supabase_admin.table("users").update({
            "trust_points": new_points,
            "trust_tier": new_tier,
        }).eq("id", user_id).execute()

        logger.info(
            f"[trust] +{pts} pts ({event}) → user {user_id} "
            f"now {new_points} pts / tier={new_tier}"
        )
    except Exception as e:
        logger.warning(f"[trust] award_points failed for {user_id}: {e}")
