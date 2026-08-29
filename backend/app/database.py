"""Database engine and request-scoped session."""

from collections.abc import Generator

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings
from .email_delivery_migration import LEGACY_EMAIL_ACCEPTANCE_MIGRATION


class Base(DeclarativeBase):
    pass


if settings.turso_database_url:
    remote_url = settings.turso_database_url.replace("libsql://", "", 1)
    engine_url = f"sqlite+libsql://{remote_url}?secure=true"
    connect_args = {"auth_token": settings.turso_auth_token}
else:
    engine_url = settings.database_url
    connect_args = {"check_same_thread": False} if engine_url.startswith("sqlite") else {}

engine = create_engine(engine_url, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def ensure_member_profile_columns() -> None:
    """Add managed public profile fields to existing SQLite or Turso member tables."""
    existing = {column["name"] for column in inspect(engine).get_columns("members")}
    columns = {
        "profile_image_url": "TEXT NOT NULL DEFAULT ''",
        "gnsrl_role": "TEXT NOT NULL DEFAULT ''",
        "short_bio": "TEXT NOT NULL DEFAULT ''",
        "linkedin_url": "TEXT NOT NULL DEFAULT ''",
        "show_on_about": "BOOLEAN NOT NULL DEFAULT 0",
        "show_on_team": "BOOLEAN NOT NULL DEFAULT 0",
        "display_order": "INTEGER NOT NULL DEFAULT 0",
        "renewed_on": "DATE",
        "profile_status": "TEXT NOT NULL DEFAULT 'approved'",
        "profile_draft_json": "TEXT NOT NULL DEFAULT ''",
        "mobile": "TEXT NOT NULL DEFAULT ''",
        "region": "TEXT NOT NULL DEFAULT ''",
        "current_role": "TEXT NOT NULL DEFAULT ''",
        "organization": "TEXT NOT NULL DEFAULT ''",
        "pathway": "TEXT NOT NULL DEFAULT 'Membership'",
        "research_domains_json": "TEXT NOT NULL DEFAULT '[]'",
        "is_active": "BOOLEAN NOT NULL DEFAULT 1",
        "deactivated_at": "DATETIME",
        "deactivation_reason": "TEXT NOT NULL DEFAULT ''",
        "is_deleted": "BOOLEAN NOT NULL DEFAULT 0",
        "deleted_at": "DATETIME",
        "deleted_by": "INTEGER",
    }
    with engine.begin() as connection:
        for name, definition in columns.items():
            if name not in existing:
                connection.execute(text(f"ALTER TABLE members ADD COLUMN {name} {definition}"))
        connection.execute(
            text("CREATE INDEX IF NOT EXISTS idx_members_active_end_date ON members(is_active, end_date)")
        )
        connection.execute(
            text("CREATE INDEX IF NOT EXISTS idx_members_deleted_end_date ON members(is_deleted, end_date)")
        )
        connection.execute(text("PRAGMA optimize"))


def ensure_contact_columns() -> None:
    """Add Join page contact fields to existing SQLite or Turso databases."""
    existing = {column["name"] for column in inspect(engine).get_columns("contact_settings")}
    columns = {
        "address": "TEXT NOT NULL DEFAULT ''",
        "response_note": "TEXT NOT NULL DEFAULT ''",
        "interest_options_json": "TEXT NOT NULL DEFAULT '[]'",
        "show_address": "BOOLEAN NOT NULL DEFAULT 0",
        "partnership_email": "TEXT NOT NULL DEFAULT ''",
        "membership_email": "TEXT NOT NULL DEFAULT ''",
    }
    with engine.begin() as connection:
        for name, definition in columns.items():
            if name not in existing:
                connection.execute(text(f"ALTER TABLE contact_settings ADD COLUMN {name} {definition}"))


def ensure_admin_workflow_columns() -> None:
    """Add review, reply and partnership workflow fields without destructive migrations."""
    table_columns = {
        "membership_requests": {
            "review_notes": "TEXT NOT NULL DEFAULT ''",
            "section_reviews_json": "TEXT NOT NULL DEFAULT '{}'",
            "is_deleted": "BOOLEAN NOT NULL DEFAULT 0",
            "deletion_reason": "TEXT NOT NULL DEFAULT ''",
            "deleted_at": "DATETIME",
            "deleted_by": "INTEGER",
        },
        "contact_enquiries": {
            "reply_text": "TEXT NOT NULL DEFAULT ''",
            "replied_at": "DATETIME",
        },
        "partnership_settings": {
            "categories_json": "TEXT NOT NULL DEFAULT '[]'",
        },
    }
    with engine.begin() as connection:
        for table, columns in table_columns.items():
            existing = {column["name"] for column in inspect(engine).get_columns(table)}
            for name, definition in columns.items():
                if name not in existing:
                    connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {definition}"))


def ensure_content_columns() -> None:
    """Add Insights editorial metadata to existing content tables."""
    existing = {column["name"] for column in inspect(engine).get_columns("content_entries")}
    columns = {
        "content_type": "TEXT NOT NULL DEFAULT ''",
        "interview_format": "TEXT NOT NULL DEFAULT ''",
        "author_name": "TEXT NOT NULL DEFAULT ''",
        "author_role": "TEXT NOT NULL DEFAULT ''",
        "published_at": "TEXT NOT NULL DEFAULT ''",
        "duration_label": "TEXT NOT NULL DEFAULT ''",
        "topic": "TEXT NOT NULL DEFAULT ''",
        "is_featured": "BOOLEAN NOT NULL DEFAULT 0",
        "display_order": "INTEGER NOT NULL DEFAULT 0",
        "workflow_status": "TEXT NOT NULL DEFAULT 'live'",
        "is_searchable": "BOOLEAN NOT NULL DEFAULT 1",
        "scheduled_at": "TEXT NOT NULL DEFAULT ''",
    }
    with engine.begin() as connection:
        for name, definition in columns.items():
            if name not in existing:
                connection.execute(text(f"ALTER TABLE content_entries ADD COLUMN {name} {definition}"))


def ensure_role_columns() -> None:
    """Add configurable access and approval scopes to existing roles."""
    existing = {column["name"] for column in inspect(engine).get_columns("roles")}
    columns = {
        "permissions_json": "TEXT NOT NULL DEFAULT '[]'",
        "approval_scopes_json": "TEXT NOT NULL DEFAULT '[]'",
        "max_assignments": "INTEGER NOT NULL DEFAULT 0",
        "is_deleted": "BOOLEAN NOT NULL DEFAULT 0",
    }
    with engine.begin() as connection:
        for name, definition in columns.items():
            if name not in existing:
                connection.execute(text(f"ALTER TABLE roles ADD COLUMN {name} {definition}"))
        connection.execute(
            text("CREATE INDEX IF NOT EXISTS idx_roles_active_name ON roles(is_deleted, name)")
        )
        connection.execute(text("PRAGMA optimize"))


def ensure_admin_identity_columns() -> None:
    """Add named identities and Super Admin metadata to existing user tables."""
    existing = {column["name"] for column in inspect(engine).get_columns("admin_users")}
    columns = {
        "full_name": "TEXT NOT NULL DEFAULT ''",
        "display_name": "TEXT NOT NULL DEFAULT ''",
        "mobile": "TEXT NOT NULL DEFAULT ''",
        "secondary_email": "TEXT NOT NULL DEFAULT ''",
        "is_super_admin": "BOOLEAN NOT NULL DEFAULT 0",
    }
    with engine.begin() as connection:
        for name, definition in columns.items():
            if name not in existing:
                connection.execute(text(f"ALTER TABLE admin_users ADD COLUMN {name} {definition}"))


def ensure_email_message_columns() -> None:
    """Add message delivery controls to existing databases."""
    existing = {column["name"] for column in inspect(engine).get_columns("email_message_templates")}
    template_columns = {
        "send_automatically": "BOOLEAN NOT NULL DEFAULT 1",
        "sender_email": "TEXT NOT NULL DEFAULT ''",
        "delay_minutes": "INTEGER NOT NULL DEFAULT 0",
        "renewal_notice_days": "INTEGER NOT NULL DEFAULT 30",
        "renewal_frequency_days": "INTEGER NOT NULL DEFAULT 3",
    }
    with engine.begin() as connection:
        for name, definition in template_columns.items():
            if name not in existing:
                connection.execute(
                    text(f"ALTER TABLE email_message_templates ADD COLUMN {name} {definition}")
                )
        connection.execute(
            text(
                "UPDATE email_message_templates SET delay_minutes = 0, "
                "renewal_notice_days = CASE WHEN renewal_notice_days IN (30, 45, 60) "
                "THEN renewal_notice_days ELSE 30 END, "
                "renewal_frequency_days = CASE WHEN renewal_frequency_days IN (1, 3, 5) "
                "THEN renewal_frequency_days ELSE 3 END "
                "WHERE message_type = 'membership_renewal'"
            )
        )
    purpose_existing = {column["name"] for column in inspect(engine).get_columns("email_message_purposes")}
    if "is_deleted" not in purpose_existing:
        with engine.begin() as connection:
            connection.execute(
                text("ALTER TABLE email_message_purposes ADD COLUMN is_deleted BOOLEAN NOT NULL DEFAULT 0")
            )
    delivery_existing = {column["name"] for column in inspect(engine).get_columns("email_delivery_logs")}
    delivery_columns = {
        "sender_email": "TEXT NOT NULL DEFAULT ''",
        "content": "TEXT NOT NULL DEFAULT ''",
        "scheduled_for": "DATETIME",
        "sent_at": "DATETIME",
        "accepted_at": "DATETIME",
        "provider_message_id": "TEXT NOT NULL DEFAULT ''",
    }
    with engine.begin() as connection:
        for name, definition in delivery_columns.items():
            if name not in delivery_existing:
                connection.execute(text(f"ALTER TABLE email_delivery_logs ADD COLUMN {name} {definition}"))
        connection.execute(text(LEGACY_EMAIL_ACCEPTANCE_MIGRATION))
        connection.execute(
            text(
                "CREATE INDEX IF NOT EXISTS idx_email_delivery_template_recipient_created "
                "ON email_delivery_logs(template_id, recipient, created_at)"
            )
        )
        connection.execute(text("PRAGMA optimize"))


def get_db() -> Generator[Session, None, None]:
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
