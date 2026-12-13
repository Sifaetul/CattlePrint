"""UTC timestamp helper for database columns stored without timezone metadata."""

from datetime import datetime, timezone


def utcnow_naive() -> datetime:
    """Return UTC now as a naive value for the current ``DateTime`` columns."""
    return datetime.now(timezone.utc).replace(tzinfo=None)
