"""Dependency-free compatibility E-mail migration statements."""

LEGACY_EMAIL_ACCEPTANCE_MIGRATION = (
    "UPDATE email_delivery_logs SET status = 'accepted', "
    "accepted_at = COALESCE(accepted_at, sent_at) WHERE status = 'sent'"
)
