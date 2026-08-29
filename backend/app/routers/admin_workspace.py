"""Admin workspace settings, notifications and secure password recovery."""

from __future__ import annotations

import hashlib
import secrets
import smtplib
from datetime import UTC, date, datetime, timedelta
from email.message import EmailMessage

from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select

from ..config import settings
from ..dependencies import AdminOnly, CurrentUser, Database
from ..models import (
    AdminUiSetting,
    AdminSession,
    AdminUser,
    ContactEnquiry,
    ContentEntry,
    Member,
    MembershipRequest,
    PasswordResetRequest,
    UserChangeRequest,
)
from ..schemas import (
    AdminUserView,
    ForgotPasswordPayload,
    PasswordResetView,
    ResetPasswordPayload,
    UiSettingsPayload,
    UserChangeCreate,
    UserChangeView,
    UserProfileUpdate,
)
from ..security import hash_password, password_policy_error, verify_password
from ..smtp_security import verified_smtp_tls_context

router = APIRouter(tags=["admin workspace"])


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _settings(db: Database) -> AdminUiSetting:
    value = db.get(AdminUiSetting, 1)
    if not value:
        value = AdminUiSetting(id=1)
        db.add(value)
        db.commit()
        db.refresh(value)
    return value


def _reset_view(item: PasswordResetRequest) -> PasswordResetView:
    return PasswordResetView(
        id=item.id,
        username=item.user.username,
        status=item.status,
        requested_at=item.requested_at,
        reset_at=item.reset_at,
        reviewed_at=item.reviewed_at,
    )


def _can_approve(user: AdminUser, scope: str) -> bool:
    return user.is_master_admin or scope in user.approval_scopes


def _change_view(item: UserChangeRequest, db: Database) -> UserChangeView:
    owner = db.get(AdminUser, item.user_id)
    return UserChangeView(
        id=item.id,
        user_id=item.user_id,
        username=owner.username if owner else "",
        full_name=owner.full_name if owner else "",
        change_type=item.change_type,
        proposed_value="••••••••" if item.change_type == "password" else item.proposed_value,
        status=item.status,
        requested_at=item.requested_at,
        reviewed_at=item.reviewed_at,
    )


def _send_reset_email(recipient: str, reset_url: str) -> bool:
    if not settings.smtp_host or not settings.reset_email_from:
        return False
    message = EmailMessage()
    message["Subject"] = "Reset your GNSRL administrator password"
    message["From"] = settings.reset_email_from
    message["To"] = recipient
    message.set_content(
        "A password reset was requested for your GNSRL administrator account.\n\n"
        f"Open this secure link: {reset_url}\n\n"
        "This link expires in 60 minutes and can be used only once. If you did not request this "
        "change, you can safely ignore this email."
    )
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as server:
        server.starttls(context=verified_smtp_tls_context())
        if settings.smtp_username:
            server.login(settings.smtp_username, settings.smtp_password)
        server.send_message(message)
    return True


@router.get("/auth/settings", response_model=UiSettingsPayload)
def public_login_settings(db: Database) -> AdminUiSetting:
    return _settings(db)


@router.get("/admin/profile", response_model=AdminUserView)
def get_profile(user: CurrentUser) -> AdminUser:
    return user


@router.put("/admin/profile", response_model=AdminUserView)
def update_profile(payload: UserProfileUpdate, user: CurrentUser, db: Database) -> AdminUser:
    user.full_name = payload.full_name.strip()
    user.mobile = payload.mobile.strip()
    secondary = str(payload.secondary_email or "").lower()
    if secondary and "@" not in secondary:
        raise HTTPException(status_code=422, detail="Enter a valid secondary email address")
    if secondary != user.secondary_email:
        duplicate = (
            db.scalar(
                select(AdminUser.id).where(
                    (AdminUser.id != user.id)
                    & ((AdminUser.username == secondary) | (AdminUser.secondary_email == secondary))
                )
            )
            if secondary
            else None
        )
        if duplicate:
            raise HTTPException(status_code=409, detail="That email is already linked to another user")
        if user.is_super_admin:
            user.secondary_email = secondary
        else:
            db.add(
                UserChangeRequest(user_id=user.id, change_type="secondary_email", proposed_value=secondary)
            )
    db.commit()
    db.refresh(user)
    return user


@router.post("/admin/profile/change-request", response_model=UserChangeView)
def request_profile_change(payload: UserChangeCreate, user: CurrentUser, db: Database) -> UserChangeView:
    value = payload.value.strip()
    secret_hash = ""
    if payload.change_type in {"email", "secondary_email"}:
        value = value.lower()
        if "@" not in value:
            raise HTTPException(status_code=422, detail="Enter a valid email address")
        duplicate = db.scalar(
            select(AdminUser.id).where(
                (AdminUser.id != user.id)
                & ((AdminUser.username == value) | (AdminUser.secondary_email == value))
            )
        )
        if duplicate:
            raise HTTPException(status_code=409, detail="That email is already linked to another user")
    elif payload.change_type == "display_name":
        if len(value) < 2:
            raise HTTPException(status_code=422, detail="Display name must contain at least two characters")
    else:
        if not verify_password(payload.current_password, user.password_hash):
            raise HTTPException(status_code=401, detail="Current password is incorrect")
        if len(value) < 8:
            raise HTTPException(status_code=422, detail="New password must contain at least eight characters")
        secret_hash, value = hash_password(value), ""
    db.query(UserChangeRequest).filter(
        UserChangeRequest.user_id == user.id,
        UserChangeRequest.change_type == payload.change_type,
        UserChangeRequest.status == "awaiting_approval",
    ).update({"status": "superseded"}, synchronize_session=False)
    item = UserChangeRequest(
        user_id=user.id,
        change_type=payload.change_type,
        proposed_value=value,
        proposed_secret_hash=secret_hash,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _change_view(item, db)


@router.get("/admin/account-approvals", response_model=list[UserChangeView])
def account_approvals(user: CurrentUser, db: Database) -> list[UserChangeView]:
    if not _can_approve(user, "account_changes"):
        raise HTTPException(status_code=403, detail="Insufficient approval authority")
    return [
        _change_view(item, db)
        for item in db.scalars(select(UserChangeRequest).order_by(UserChangeRequest.requested_at.desc()))
    ]


@router.post("/admin/account-approvals/{request_id}/{decision}")
def review_account_change(request_id: int, decision: str, user: CurrentUser, db: Database) -> dict[str, str]:
    if decision not in {"approve", "reject"} or not _can_approve(user, "account_changes"):
        raise HTTPException(status_code=403, detail="Insufficient approval authority")
    item = db.get(UserChangeRequest, request_id)
    if not item or item.status != "awaiting_approval":
        raise HTTPException(status_code=409, detail="This request is no longer awaiting approval")
    if item.user_id == user.id:
        raise HTTPException(status_code=409, detail="Another approving authority must review your own change")
    owner = db.get(AdminUser, item.user_id)
    if decision == "approve" and owner:
        if item.change_type == "email":
            owner.username = item.proposed_value
        elif item.change_type == "secondary_email":
            owner.secondary_email = item.proposed_value
        elif item.change_type == "display_name":
            owner.display_name = item.proposed_value
        elif item.change_type == "password":
            owner.password_hash = item.proposed_secret_hash
    item.status = "approved" if decision == "approve" else "rejected"
    item.reviewed_at, item.reviewed_by = datetime.now(UTC), user.id
    db.commit()
    return {"status": item.status}


@router.post("/auth/forgot-password")
def forgot_password(payload: ForgotPasswordPayload, db: Database) -> dict[str, str]:
    username = str(payload.username).lower()
    user = db.scalar(
        select(AdminUser).where(
            ((AdminUser.username == username) | (AdminUser.secondary_email == username)),
            AdminUser.is_active.is_(True),
        )
    )
    generic = {"message": "If the account exists, a secure reset link has been sent."}
    if not user:
        return generic
    db.query(PasswordResetRequest).filter(
        PasswordResetRequest.user_id == user.id,
        PasswordResetRequest.status.in_(["requested", "awaiting_approval"]),
    ).update({"status": "expired"}, synchronize_session=False)
    token = secrets.token_urlsafe(40)
    reset = PasswordResetRequest(
        user_id=user.id,
        token_hash=_token_hash(token),
        expires_at=datetime.now(UTC) + timedelta(hours=1),
    )
    db.add(reset)
    db.commit()
    reset_url = f"{settings.frontend_public_url.rstrip('/')}/admin?reset_token={token}"
    try:
        sent = _send_reset_email(username, reset_url)
    except (OSError, smtplib.SMTPException):
        sent = False
    if not sent and settings.frontend_public_url.startswith(("http://localhost", "http://127.0.0.1")):
        generic["reset_url"] = reset_url
    return generic


@router.post("/auth/reset-password")
def submit_password_reset(payload: ResetPasswordPayload, db: Database) -> dict[str, str]:
    policy_error = password_policy_error(payload.password)
    if policy_error:
        raise HTTPException(status_code=422, detail=policy_error)
    reset = db.scalar(
        select(PasswordResetRequest).where(PasswordResetRequest.token_hash == _token_hash(payload.token))
    )
    now = datetime.now(UTC)
    expires_at = reset.expires_at if reset else now
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    if not reset or reset.status != "requested" or expires_at <= now or not reset.user.is_active:
        raise HTTPException(status_code=410, detail="This password reset link is invalid or expired")
    reset.user.password_hash = hash_password(payload.password)
    reset.proposed_password_hash = ""
    reset.status = "completed"
    reset.reset_at = now
    db.query(AdminSession).filter(
        AdminSession.user_id == reset.user_id,
        AdminSession.ended_at.is_(None),
    ).update({"ended_at": now}, synchronize_session=False)
    db.commit()
    return {"message": "Password reset successfully. You can now log in."}


@router.get("/admin/ui-settings", response_model=UiSettingsPayload)
def read_ui_settings(_: CurrentUser, db: Database) -> AdminUiSetting:
    return _settings(db)


@router.put("/admin/ui-settings", response_model=UiSettingsPayload)
def update_ui_settings(payload: UiSettingsPayload, _: AdminOnly, db: Database) -> AdminUiSetting:
    value = _settings(db)
    for key, item in payload.model_dump().items():
        setattr(value, key, item)
    db.commit()
    db.refresh(value)
    return value


@router.get("/admin/password-resets", response_model=list[PasswordResetView])
def list_password_resets(user: CurrentUser, db: Database) -> list[PasswordResetView]:
    if not _can_approve(user, "password_resets"):
        raise HTTPException(status_code=403, detail="Insufficient approval authority")
    values = list(db.scalars(select(PasswordResetRequest).order_by(PasswordResetRequest.requested_at.desc())))
    return [_reset_view(item) for item in values]


@router.post("/admin/password-resets/{reset_id}/{decision}")
def review_password_reset(reset_id: int, decision: str, user: CurrentUser, db: Database) -> dict[str, str]:
    if not _can_approve(user, "password_resets"):
        raise HTTPException(status_code=403, detail="Insufficient approval authority")
    if decision not in {"approve", "reject"}:
        raise HTTPException(status_code=422, detail="Review decision is invalid")
    item = db.get(PasswordResetRequest, reset_id)
    if not item or item.status != "awaiting_approval":
        raise HTTPException(status_code=409, detail="This request is no longer awaiting approval")
    if decision == "approve":
        item.user.password_hash = item.proposed_password_hash
        item.status = "approved"
    else:
        item.status = "rejected"
    item.reviewed_at = datetime.now(UTC)
    item.reviewed_by = user.id
    db.commit()
    return {"status": item.status}


@router.get("/admin/notifications")
def notifications(user: CurrentUser, db: Database) -> dict[str, object]:
    counts = {
        "membership": db.scalar(
            select(func.count(MembershipRequest.id)).where(MembershipRequest.status == "pending")
        )
        or 0,
        "contact": db.scalar(select(func.count(ContactEnquiry.id)).where(ContactEnquiry.status == "new"))
        or 0,
        "password": db.scalar(
            select(func.count(PasswordResetRequest.id)).where(
                PasswordResetRequest.status == "awaiting_approval"
            )
        )
        or 0,
        "account": db.scalar(
            select(func.count(UserChangeRequest.id)).where(UserChangeRequest.status == "awaiting_approval")
        )
        or 0,
        "expiring": (
            db.scalar(
                select(func.count(Member.id)).where(
                    Member.is_deleted.is_(False),
                    Member.is_active.is_(True),
                    Member.end_date >= date.today(),
                    Member.end_date <= date.today() + timedelta(days=45),
                )
            )
            or 0
        )
        if user.is_master_admin
        else 0,
        "content": db.scalar(
            select(func.count(ContentEntry.id)).where(ContentEntry.workflow_status == "upcoming")
        )
        or 0,
    }
    items = [
        {
            "id": "membership",
            "label": "Membership approvals",
            "detail": "Applications awaiting review",
            "count": counts["membership"],
            "section": "membershipRequests",
        },
        {
            "id": "contact",
            "label": "Contact enquiries",
            "detail": "New messages",
            "count": counts["contact"],
            "section": "contactEnquiries",
        },
        {
            "id": "password",
            "label": "Password approvals",
            "detail": "New passwords awaiting clearance",
            "count": counts["password"],
            "section": "passwordResets",
        },
        {
            "id": "account",
            "label": "Account approvals",
            "detail": "Email, display name or password changes",
            "count": counts["account"],
            "section": "passwordResets",
        },
        {
            "id": "expiring",
            "label": "Membership renewals",
            "detail": "Members expiring within 45 days",
            "count": counts["expiring"],
            "section": "members",
        },
        {
            "id": "content",
            "label": "Upcoming content",
            "detail": "Scheduled programs, publications and insights",
            "count": counts["content"],
            "section": "programs",
        },
    ]
    visible = [item for item in items if item["count"]]
    return {"total": sum(counts.values()), "items": visible}
