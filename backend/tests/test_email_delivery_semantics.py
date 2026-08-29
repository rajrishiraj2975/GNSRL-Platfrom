"""Compatibility-backend acceptance semantics and SMTP error redaction."""

import sqlite3
import ssl
import sys
from importlib import import_module
from importlib.util import find_spec
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest import TestCase
from unittest.mock import patch

from backend.app.email_delivery_migration import LEGACY_EMAIL_ACCEPTANCE_MIGRATION
from backend.app.smtp_security import verified_smtp_tls_context

if find_spec("sqlalchemy") is None:  # Keep the focused test runnable in the frontend-only checkout.
    def select_stub(*_args: object, **_kwargs: object) -> None:
        return None

    sqlalchemy = ModuleType("sqlalchemy")
    sqlalchemy.select = select_stub
    sqlalchemy_orm = ModuleType("sqlalchemy.orm")
    sqlalchemy_orm.Session = object
    models = ModuleType("backend.app.models")
    for model_name in ("EmailDeliveryLog", "EmailMessagePurpose", "EmailMessageTemplate", "Member"):
        setattr(models, model_name, object)
    sys.modules["sqlalchemy"] = sqlalchemy
    sys.modules["sqlalchemy.orm"] = sqlalchemy_orm
    sys.modules["backend.app.models"] = models

email_messages = import_module("backend.app.services.email_messages")


def delivery() -> SimpleNamespace:
    return SimpleNamespace(
        id=17,
        sender_email="GNSRL <mail@example.test>",
        recipient="member@example.test",
        subject="Security notice",
        content="No action is required.",
        status="queued",
        error_message="",
        accepted_at=None,
        provider_message_id="",
        sent_at=None,
    )


def smtp_settings() -> SimpleNamespace:
    return SimpleNamespace(
        smtp_host="smtp.example.test",
        smtp_port=587,
        smtp_username="mail@example.test",
        smtp_password="secret-password",
    )


class EmailDeliverySemanticsTests(TestCase):
    def test_template_rendering_removes_time_from_business_dates(self) -> None:
        template = SimpleNamespace(
            subject="Access effective {access_effective_at}",
            content=(
                "Password changed {password_changed_at}; invitation expires "
                "{setup_link_expiry}; duration {link_expiry}; role {role_names}."
            ),
        )

        subject, content = email_messages.render_message(
            template,
            {
                "access_effective_at": "2026-08-29T10:30:00.000Z",
                "password_changed_at": "2026-08-29T11:45:00.000Z",
                "setup_link_expiry": "2026-08-30T09:15:20.000Z",
                "link_expiry": "60 minutes",
                "role_names": "Editor",
            },
        )

        self.assertEqual(subject, "Access effective 2026-08-29")
        self.assertEqual(
            content,
            "Password changed 2026-08-29; invitation expires 2026-08-30; "
            "duration 60 minutes; role Editor.",
        )

    def test_smtp_acceptance_is_not_recorded_as_sent(self) -> None:
        captured = SimpleNamespace(message=None, context=None)

        class AcceptingSmtp:
            def __init__(self, *_args: object, **_kwargs: object) -> None:
                pass

            def __enter__(self) -> "AcceptingSmtp":
                return self

            def __exit__(self, *_args: object) -> None:
                pass

            def starttls(self, *, context: ssl.SSLContext) -> None:
                captured.context = context

            def login(self, *_args: object) -> None:
                pass

            def send_message(self, message: object) -> None:
                captured.message = message

        item = delivery()
        with (
            patch.object(email_messages, "settings", smtp_settings()),
            patch.object(email_messages.smtplib, "SMTP", AcceptingSmtp),
        ):
            email_messages._send_delivery(item)

        self.assertEqual(item.status, "accepted")
        self.assertIsNotNone(item.accepted_at)
        self.assertIsNone(item.sent_at)
        self.assertTrue(item.provider_message_id.startswith("<gnsrl-"))
        self.assertEqual(captured.message["Message-ID"], item.provider_message_id)
        self.assertEqual(captured.context.verify_mode, ssl.CERT_REQUIRED)
        self.assertTrue(captured.context.check_hostname)
        self.assertGreaterEqual(captured.context.minimum_version, ssl.TLSVersion.TLSv1_2)

    def test_smtp_failure_never_persists_reflected_credentials(self) -> None:
        class RejectingSmtp:
            def __init__(self, *_args: object, **_kwargs: object) -> None:
                pass

            def __enter__(self) -> "RejectingSmtp":
                raise email_messages.smtplib.SMTPAuthenticationError(
                    535,
                    b"secret-password for mail@example.test was rejected",
                )

            def __exit__(self, *_args: object) -> None:
                pass

        item = delivery()
        with (
            patch.object(email_messages, "settings", smtp_settings()),
            patch.object(email_messages.smtplib, "SMTP", RejectingSmtp),
        ):
            email_messages._send_delivery(item)

        self.assertEqual(item.status, "failed")
        self.assertEqual(item.error_message, "SMTP provider did not accept the E-mail (535)")
        self.assertNotIn("secret-password", item.error_message)
        self.assertNotIn("mail@example.test", item.error_message)

    def test_both_smtp_callers_share_the_verified_tls_policy(self) -> None:
        context = verified_smtp_tls_context()
        self.assertEqual(context.verify_mode, ssl.CERT_REQUIRED)
        self.assertTrue(context.check_hostname)
        self.assertGreaterEqual(context.minimum_version, ssl.TLSVersion.TLSv1_2)
        app_root = Path(email_messages.__file__).resolve().parents[1]
        for relative_path in ("services/email_messages.py", "routers/admin_workspace.py"):
            source = (app_root / relative_path).read_text(encoding="utf-8")
            self.assertIn("server.starttls(context=verified_smtp_tls_context())", source)

    def test_legacy_sent_rows_migrate_idempotently_to_provider_accepted(self) -> None:
        database = sqlite3.connect(":memory:")
        database.execute(
            "CREATE TABLE email_delivery_logs ("
            "id INTEGER PRIMARY KEY, status TEXT, sent_at TEXT, accepted_at TEXT, "
            "provider_message_id TEXT NOT NULL DEFAULT '')"
        )
        database.execute(
            "INSERT INTO email_delivery_logs(id, status, sent_at) "
            "VALUES (1, 'sent', '2026-08-29T12:00:00Z')"
        )

        database.execute(LEGACY_EMAIL_ACCEPTANCE_MIGRATION)
        database.execute(LEGACY_EMAIL_ACCEPTANCE_MIGRATION)

        row = database.execute(
            "SELECT status, sent_at, accepted_at, provider_message_id "
            "FROM email_delivery_logs WHERE id = 1"
        ).fetchone()
        self.assertEqual(
            row,
            ("accepted", "2026-08-29T12:00:00Z", "2026-08-29T12:00:00Z", ""),
        )
        database.close()
