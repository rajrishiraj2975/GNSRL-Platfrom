"""Relational models for managed site content and membership operations."""

from __future__ import annotations

import json
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Integer, String, Table, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def utc_now() -> datetime:
    return datetime.now(UTC)


user_roles = Table(
    "user_roles",
    Base.metadata,
    Column("user_id", ForeignKey("admin_users.id", ondelete="CASCADE"), primary_key=True),
    Column("role_id", ForeignKey("roles.id", ondelete="CASCADE"), primary_key=True),
)


class Role(Base):
    __tablename__ = "roles"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    description: Mapped[str] = mapped_column(String(240), default="")
    is_system: Mapped[bool] = mapped_column(Boolean, default=False)
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    permissions_json: Mapped[str] = mapped_column(Text, default="[]")
    approval_scopes_json: Mapped[str] = mapped_column(Text, default="[]")
    max_assignments: Mapped[int] = mapped_column(Integer, default=0)

    @property
    def permissions(self) -> list[str]:
        try:
            return list(json.loads(self.permissions_json or "[]"))
        except (TypeError, ValueError):
            return []

    @property
    def approval_scopes(self) -> list[str]:
        try:
            return list(json.loads(self.approval_scopes_json or "[]"))
        except (TypeError, ValueError):
            return []


class AdminUser(Base):
    __tablename__ = "admin_users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(160), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(180), default="")
    display_name: Mapped[str] = mapped_column(String(120), default="")
    mobile: Mapped[str] = mapped_column(String(80), default="")
    secondary_email: Mapped[str] = mapped_column(String(160), default="", index=True)
    is_super_admin: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(320))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    roles: Mapped[list[Role]] = relationship(secondary=user_roles, lazy="selectin")

    @property
    def permissions(self) -> list[str]:
        return sorted({value for role in self.roles for value in role.permissions})

    @property
    def approval_scopes(self) -> list[str]:
        return sorted({value for role in self.roles for value in role.approval_scopes})

    @property
    def preferred_name(self) -> str:
        return self.display_name or self.full_name or "Administrator"

    @property
    def is_master_admin(self) -> bool:
        return self.is_super_admin or any(role.name in {"Master Admin", "Admin"} for role in self.roles)


class AdminSession(Base):
    __tablename__ = "admin_sessions"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("admin_users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)


class UserChangeRequest(Base):
    __tablename__ = "user_change_requests"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("admin_users.id", ondelete="CASCADE"), index=True)
    change_type: Mapped[str] = mapped_column(String(32), index=True)
    proposed_value: Mapped[str] = mapped_column(Text, default="")
    proposed_secret_hash: Mapped[str] = mapped_column(String(320), default="")
    status: Mapped[str] = mapped_column(String(32), default="awaiting_approval", index=True)
    requested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("admin_users.id"), nullable=True)


class ContactSetting(Base):
    __tablename__ = "contact_settings"

    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    address: Mapped[str] = mapped_column(Text, default="")
    mobile: Mapped[str] = mapped_column(String(80), default="")
    email: Mapped[str] = mapped_column(String(160), default="")
    partnership_email: Mapped[str] = mapped_column(String(160), default="")
    membership_email: Mapped[str] = mapped_column(String(160), default="")
    response_note: Mapped[str] = mapped_column(String(300), default="")
    interest_options_json: Mapped[str] = mapped_column(Text, default="[]")
    show_address: Mapped[bool] = mapped_column(Boolean, default=False)
    show_mobile: Mapped[bool] = mapped_column(Boolean, default=False)
    show_email: Mapped[bool] = mapped_column(Boolean, default=False)


class ContactEnquiry(Base):
    __tablename__ = "contact_enquiries"

    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(180))
    mobile: Mapped[str] = mapped_column(String(80))
    email: Mapped[str] = mapped_column(String(160))
    area_of_interest: Mapped[str] = mapped_column(String(160), index=True)
    description: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(32), default="new", index=True)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    reply_text: Mapped[str] = mapped_column(Text, default="")
    replied_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class SocialLink(Base):
    __tablename__ = "social_links"

    platform: Mapped[str] = mapped_column(String(24), primary_key=True)
    url: Mapped[str] = mapped_column(String(500), default="")
    is_visible: Mapped[bool] = mapped_column(Boolean, default=False)


class LegalPage(Base):
    __tablename__ = "legal_pages"

    slug: Mapped[str] = mapped_column(String(80), primary_key=True)
    title: Mapped[str] = mapped_column(String(160))
    content: Mapped[str] = mapped_column(Text, default="")
    is_visible: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class LegalPageHistory(Base):
    __tablename__ = "legal_page_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(80), index=True)
    title: Mapped[str] = mapped_column(String(160))
    content: Mapped[str] = mapped_column(Text, default="")
    is_visible: Mapped[bool] = mapped_column(Boolean, default=True)
    changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)
    changed_by: Mapped[int | None] = mapped_column(ForeignKey("admin_users.id"), nullable=True)


class ContentEntry(Base):
    __tablename__ = "content_entries"

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(24), index=True)
    slug: Mapped[str] = mapped_column(String(200), unique=True, index=True)
    header: Mapped[str] = mapped_column(String(240))
    image_url: Mapped[str] = mapped_column(String(500), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    content: Mapped[str] = mapped_column(Text, default="")
    external_url: Mapped[str] = mapped_column(String(500), default="")
    is_published: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    workflow_status: Mapped[str] = mapped_column(String(24), default="live", index=True)
    is_searchable: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    scheduled_at: Mapped[str] = mapped_column(String(16), default="")
    content_type: Mapped[str] = mapped_column(String(24), default="")
    interview_format: Mapped[str] = mapped_column(String(24), default="")
    author_name: Mapped[str] = mapped_column(String(180), default="")
    author_role: Mapped[str] = mapped_column(String(180), default="")
    published_at: Mapped[str] = mapped_column(String(10), default="")
    duration_label: Mapped[str] = mapped_column(String(80), default="")
    topic: Mapped[str] = mapped_column(String(120), default="")
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    display_order: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class MembershipIdSetting(Base):
    __tablename__ = "membership_id_settings"

    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    prefix: Mapped[str] = mapped_column(String(32), default="GNSRL")
    separator: Mapped[str] = mapped_column(String(3), default="-")
    digits: Mapped[int] = mapped_column(Integer, default=5)
    include_year: Mapped[bool] = mapped_column(Boolean, default=True)
    year_digits: Mapped[int] = mapped_column(Integer, default=4)
    next_number: Mapped[int] = mapped_column(Integer, default=1)


class MembershipFormSetting(Base):
    __tablename__ = "membership_form_settings"

    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    title: Mapped[str] = mapped_column(String(160))
    introduction: Mapped[str] = mapped_column(Text, default="")
    confirmation: Mapped[str] = mapped_column(Text, default="")
    submit_label: Mapped[str] = mapped_column(String(80))
    is_open: Mapped[bool] = mapped_column(Boolean, default=True)
    sections_json: Mapped[str] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class PartnershipSetting(Base):
    __tablename__ = "partnership_settings"

    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    is_visible: Mapped[bool] = mapped_column(Boolean, default=False)
    partners_json: Mapped[str] = mapped_column(Text, default="[]")
    categories_json: Mapped[str] = mapped_column(Text, default="[]")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class MembershipRequest(Base):
    __tablename__ = "membership_requests"

    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(180))
    email: Mapped[str] = mapped_column(String(180), index=True)
    region: Mapped[str] = mapped_column(String(160), default="")
    current_role: Mapped[str] = mapped_column(String(160), default="")
    organization: Mapped[str] = mapped_column(String(200), default="")
    pathway: Mapped[str] = mapped_column(String(120), default="Membership")
    statement: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(24), default="pending", index=True)
    payment_status: Mapped[str] = mapped_column(String(24), default="pending")
    payment_reference: Mapped[str] = mapped_column(String(160), default="")
    review_notes: Mapped[str] = mapped_column(Text, default="")
    section_reviews_json: Mapped[str] = mapped_column(Text, default="{}")
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    deletion_reason: Mapped[str] = mapped_column(Text, default="")
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deleted_by: Mapped[int | None] = mapped_column(Integer, nullable=True)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    answers: Mapped[list[MembershipRequestAnswer]] = relationship(
        back_populates="request",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    @property
    def section_reviews(self) -> dict[str, bool]:
        try:
            return dict(json.loads(self.section_reviews_json or "{}"))
        except (TypeError, ValueError):
            return {}


class MembershipRequestAnswer(Base):
    __tablename__ = "membership_request_answers"

    id: Mapped[int] = mapped_column(primary_key=True)
    request_id: Mapped[int] = mapped_column(
        ForeignKey("membership_requests.id", ondelete="CASCADE"), index=True
    )
    field_key: Mapped[str] = mapped_column(String(64))
    label: Mapped[str] = mapped_column(String(240))
    value: Mapped[str] = mapped_column(Text, default="")
    request: Mapped[MembershipRequest] = relationship(back_populates="answers")


class Member(Base):
    __tablename__ = "members"

    id: Mapped[int] = mapped_column(primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("membership_requests.id"), unique=True)
    membership_id: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(180))
    email: Mapped[str] = mapped_column(String(180), index=True)
    start_date: Mapped[date] = mapped_column(Date)
    renewed_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    end_date: Mapped[date] = mapped_column(Date, index=True)
    tenure_months: Mapped[int] = mapped_column(Integer)
    profile_image_url: Mapped[str] = mapped_column(Text, default="")
    gnsrl_role: Mapped[str] = mapped_column(String(160), default="")
    short_bio: Mapped[str] = mapped_column(Text, default="")
    linkedin_url: Mapped[str] = mapped_column(Text, default="")
    show_on_about: Mapped[bool] = mapped_column(Boolean, default=False)
    show_on_team: Mapped[bool] = mapped_column(Boolean, default=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0)
    profile_status: Mapped[str] = mapped_column(String(32), default="approved")
    profile_draft_json: Mapped[str] = mapped_column(Text, default="")
    mobile: Mapped[str] = mapped_column(String(80), default="")
    region: Mapped[str] = mapped_column(String(160), default="")
    current_role: Mapped[str] = mapped_column(String(160), default="")
    organization: Mapped[str] = mapped_column(String(200), default="")
    pathway: Mapped[str] = mapped_column(String(120), default="Membership")
    research_domains_json: Mapped[str] = mapped_column(Text, default="[]")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    deactivated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deactivation_reason: Mapped[str] = mapped_column(Text, default="")
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deleted_by: Mapped[int | None] = mapped_column(ForeignKey("admin_users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    @property
    def research_domains(self) -> list[str]:
        try:
            return list(json.loads(self.research_domains_json or "[]"))
        except (TypeError, ValueError):
            return []

    @property
    def membership_status(self) -> str:
        today = date.today()
        if self.is_deleted:
            return "deleted"
        if self.end_date < today:
            return "expired"
        if not self.is_active:
            return "deactivated"
        if self.end_date <= today + timedelta(days=30):
            return "near_renewal"
        return "active"


class EmailMessageTemplate(Base):
    __tablename__ = "email_message_templates"

    id: Mapped[int] = mapped_column(primary_key=True)
    message_type: Mapped[str] = mapped_column(String(40), default="general", index=True)
    name: Mapped[str] = mapped_column(String(160))
    subject: Mapped[str] = mapped_column(String(240))
    content: Mapped[str] = mapped_column(Text)
    sender_email: Mapped[str] = mapped_column(String(180), default="")
    delay_minutes: Mapped[int] = mapped_column(Integer, default=0)
    renewal_notice_days: Mapped[int] = mapped_column(Integer, default=30)
    renewal_frequency_days: Mapped[int] = mapped_column(Integer, default=3)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    send_automatically: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class EmailMessagePurpose(Base):
    __tablename__ = "email_message_purposes"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    label: Mapped[str] = mapped_column(String(100))
    description: Mapped[str] = mapped_column(String(300), default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    is_system: Mapped[bool] = mapped_column(Boolean, default=False)
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class EmailDeliveryLog(Base):
    __tablename__ = "email_delivery_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    template_id: Mapped[int | None] = mapped_column(ForeignKey("email_message_templates.id"), nullable=True)
    recipient: Mapped[str] = mapped_column(String(180), index=True)
    sender_email: Mapped[str] = mapped_column(String(180), default="")
    subject: Mapped[str] = mapped_column(String(240))
    content: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(32), default="queued", index=True)
    error_message: Mapped[str] = mapped_column(Text, default="")
    scheduled_for: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    provider_message_id: Mapped[str] = mapped_column(String(255), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class AdminUiSetting(Base):
    __tablename__ = "admin_ui_settings"

    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    password_reveal_seconds: Mapped[int] = mapped_column(Integer, default=2)
    density: Mapped[str] = mapped_column(String(24), default="compact")
    notifications_enabled: Mapped[bool] = mapped_column(Boolean, default=True)


class PasswordResetRequest(Base):
    __tablename__ = "password_reset_requests"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("admin_users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    proposed_password_hash: Mapped[str] = mapped_column(String(320), default="")
    status: Mapped[str] = mapped_column(String(32), default="requested", index=True)
    requested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    reset_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("admin_users.id"), nullable=True)
    user: Mapped[AdminUser] = relationship(foreign_keys=[user_id], lazy="joined")
