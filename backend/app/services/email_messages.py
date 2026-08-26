"""Configurable transactional membership email delivery."""

from __future__ import annotations

import smtplib
from datetime import UTC, date, datetime, timedelta
from email.message import EmailMessage

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import EmailDeliveryLog, EmailMessagePurpose, EmailMessageTemplate, Member

RENEWAL_NOTICE_OPTIONS = {30, 45, 60}
RENEWAL_FREQUENCY_OPTIONS = {1, 3, 5}


def render_message(template: EmailMessageTemplate, values: dict[str, str]) -> tuple[str, str]:
    subject, content = template.subject, template.content
    for key, value in values.items():
        subject = subject.replace("{" + key + "}", value)
        content = content.replace("{" + key + "}", value)
    return subject, content


def deliver_configured_message(
    db: Session,
    message_type: str,
    recipient: str,
    values: dict[str, str],
) -> str:
    template = db.scalar(
        select(EmailMessageTemplate)
        .join(
            EmailMessagePurpose,
            EmailMessagePurpose.slug == EmailMessageTemplate.message_type,
        )
        .where(
            EmailMessageTemplate.message_type == message_type,
            EmailMessageTemplate.is_active.is_(True),
            EmailMessageTemplate.send_automatically.is_(True),
            EmailMessagePurpose.is_active.is_(True),
            EmailMessagePurpose.is_deleted.is_(False),
        )
        .order_by(EmailMessageTemplate.updated_at.desc(), EmailMessageTemplate.id.desc())
    )
    if not template:
        return "not_configured"
    subject, content = render_message(template, values)
    delay_minutes = (
        0 if message_type == "membership_renewal" else max(0, min(600, template.delay_minutes or 0))
    )
    now = datetime.now(UTC)
    delivery = EmailDeliveryLog(
        template_id=template.id,
        recipient=recipient,
        sender_email=template.sender_email or settings.reset_email_from,
        subject=subject,
        content=content,
        status="scheduled" if delay_minutes else "queued",
        scheduled_for=now + timedelta(minutes=delay_minutes),
    )
    db.add(delivery)
    db.flush()
    if delay_minutes:
        return "scheduled"
    _send_delivery(delivery)
    return delivery.status


def _send_delivery(delivery: EmailDeliveryLog) -> None:
    """Send one rendered delivery without changing its immutable template snapshot."""
    if not settings.smtp_host or not delivery.sender_email:
        delivery.status = "queued"
        delivery.error_message = "Email provider or sender email is not configured"
        return
    message = EmailMessage()
    message["Subject"] = delivery.subject
    message["From"] = delivery.sender_email
    message["To"] = delivery.recipient
    message.set_content(delivery.content)
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as server:
            server.starttls()
            if settings.smtp_username:
                server.login(settings.smtp_username, settings.smtp_password)
            server.send_message(message)
        delivery.status = "sent"
        delivery.error_message = ""
        delivery.sent_at = datetime.now(UTC)
    except (OSError, smtplib.SMTPException) as exc:
        delivery.status = "failed"
        delivery.error_message = str(exc)[:1000]


def process_due_email_deliveries(db: Session) -> int:
    """Deliver persisted messages whose configured delay has elapsed."""
    if not settings.smtp_host:
        return 0
    due = list(
        db.scalars(
            select(EmailDeliveryLog)
            .where(
                EmailDeliveryLog.status == "scheduled",
                EmailDeliveryLog.scheduled_for <= datetime.now(UTC),
            )
            .order_by(EmailDeliveryLog.scheduled_for, EmailDeliveryLog.id)
            .limit(50)
        )
    )
    for delivery in due:
        _send_delivery(delivery)
    if due:
        db.commit()
    return len(due)


def process_membership_renewal_reminders(db: Session) -> int:
    """Create renewal reminders from each active member's known end date."""
    template = db.scalar(
        select(EmailMessageTemplate)
        .join(EmailMessagePurpose, EmailMessagePurpose.slug == EmailMessageTemplate.message_type)
        .where(
            EmailMessageTemplate.message_type == "membership_renewal",
            EmailMessageTemplate.is_active.is_(True),
            EmailMessageTemplate.send_automatically.is_(True),
            EmailMessagePurpose.is_active.is_(True),
            EmailMessagePurpose.is_deleted.is_(False),
        )
        .order_by(EmailMessageTemplate.updated_at.desc(), EmailMessageTemplate.id.desc())
    )
    if not template:
        return 0

    notice_days = (
        template.renewal_notice_days if template.renewal_notice_days in RENEWAL_NOTICE_OPTIONS else 30
    )
    frequency_days = (
        template.renewal_frequency_days if template.renewal_frequency_days in RENEWAL_FREQUENCY_OPTIONS else 3
    )
    today = date.today()
    now = datetime.now(UTC)
    members = list(
        db.scalars(
            select(Member).where(
                Member.is_deleted.is_(False),
                Member.is_active.is_(True),
                Member.end_date >= today,
                Member.end_date <= today + timedelta(days=notice_days),
                Member.email != "",
            )
        )
    )
    created = 0
    for member in members:
        last_created = db.scalar(
            select(EmailDeliveryLog.created_at)
            .where(
                EmailDeliveryLog.template_id == template.id,
                EmailDeliveryLog.recipient == member.email,
            )
            .order_by(EmailDeliveryLog.created_at.desc())
            .limit(1)
        )
        if last_created:
            comparable_last = last_created if last_created.tzinfo else last_created.replace(tzinfo=UTC)
            if comparable_last > now - timedelta(days=frequency_days):
                continue
        days_remaining = max(0, (member.end_date - today).days)
        deliver_configured_message(
            db,
            "membership_renewal",
            member.email,
            {
                "full_name": member.full_name,
                "email": member.email,
                "membership_id": member.membership_id,
                "membership_start_date": member.start_date.isoformat(),
                "membership_end_date": member.end_date.isoformat(),
                "renewal_days_remaining": str(days_remaining),
            },
        )
        created += 1
    if created:
        db.commit()
    return created
