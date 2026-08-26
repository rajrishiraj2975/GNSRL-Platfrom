"""Membership settings, form builder, approvals and member registers."""

import json
from datetime import UTC, date, datetime

from fastapi import APIRouter, HTTPException
from sqlalchemy import case, or_, select

from ..dependencies import AdminOnly, Database, MembershipManager
from ..models import (
    AdminUser,
    AdminSession,
    EmailMessagePurpose,
    EmailMessageTemplate,
    Member,
    MembershipFormSetting,
    MembershipIdSetting,
    MembershipRequest,
)
from ..schemas import (
    EmailMessagePayload,
    EmailMessagePurposeView,
    EmailMessageView,
    MemberActivationPayload,
    MemberEmailPayload,
    MemberProfilePayload,
    MembershipApproval,
    MembershipFormSettings,
    MembershipIdPayload,
    MembershipIdView,
    MembershipRequestDeletionPayload,
    MembershipRequestView,
    MembershipReviewSave,
    MemberView,
)
from ..security import hash_password
from ..services.email_messages import deliver_configured_message
from ..services.membership import add_months, format_membership_id
from ..services.membership_forms import membership_form_view, standardize_membership_sections

router = APIRouter(prefix="/admin", tags=["admin membership"])
FIXED_EMAIL_PURPOSES = {
    "general": "General Enquire",
    "membership_approved": "Membership Approved",
    "membership_rejected": "Membership Rejected",
    "membership_renewal": "Membership Renewal",
    "membership_deactivated": "Membership Deactivated",
}


def _linked_admin_user(member: Member, db: Database) -> AdminUser | None:
    return db.scalar(
        select(AdminUser)
        .where(or_(AdminUser.username == member.email, AdminUser.secondary_email == member.email))
        .order_by(AdminUser.is_super_admin.desc(), AdminUser.id)
    )


def _member_view(member: Member, db: Database) -> dict:
    view = MemberView.model_validate(member).model_dump()
    linked_user = _linked_admin_user(member, db)
    roles = sorted(role.name for role in linked_user.roles if not role.is_deleted) if linked_user else []
    if linked_user and linked_user.is_super_admin:
        roles.insert(0, "Super Admin")
    view.update(
        admin_user_id=linked_user.id if linked_user else None,
        admin_login_available=bool(linked_user),
        admin_login_active=bool(
            linked_user
            and linked_user.is_active
            and member.is_active
            and not member.is_deleted
            and member.end_date >= date.today()
        ),
        admin_is_super_admin=bool(linked_user and linked_user.is_super_admin),
        admin_roles=roles,
    )
    return view


@router.get("/email-message-purposes", response_model=list[EmailMessagePurposeView])
def list_email_message_purposes(_: MembershipManager, db: Database) -> list[EmailMessagePurpose]:
    query = (
        select(EmailMessagePurpose)
        .where(
            EmailMessagePurpose.slug.in_(FIXED_EMAIL_PURPOSES),
            EmailMessagePurpose.is_deleted.is_(False),
        )
        .order_by(EmailMessagePurpose.id)
    )
    return list(db.scalars(query))


@router.get("/email-messages", response_model=list[EmailMessageView])
def list_email_messages(_: MembershipManager, db: Database) -> list[EmailMessageTemplate]:
    visible_purposes = select(EmailMessagePurpose.slug).where(
        EmailMessagePurpose.slug.in_(FIXED_EMAIL_PURPOSES),
        EmailMessagePurpose.is_deleted.is_(False),
    )
    return list(
        db.scalars(
            select(EmailMessageTemplate)
            .where(EmailMessageTemplate.message_type.in_(visible_purposes))
            .order_by(
                case(
                    {purpose: order for order, purpose in enumerate(FIXED_EMAIL_PURPOSES)},
                    value=EmailMessageTemplate.message_type,
                    else_=99,
                )
            )
        )
    )


@router.post("/email-messages", response_model=EmailMessageView)
def create_email_message(
    payload: EmailMessagePayload,
    _: MembershipManager,
    db: Database,
) -> EmailMessageTemplate:
    if not db.scalar(
        select(EmailMessagePurpose).where(
            EmailMessagePurpose.slug == payload.message_type,
            EmailMessagePurpose.slug.in_(FIXED_EMAIL_PURPOSES),
            EmailMessagePurpose.is_deleted.is_(False),
        )
    ):
        raise HTTPException(status_code=422, detail="Select a valid message purpose")
    if db.scalar(
        select(EmailMessageTemplate).where(EmailMessageTemplate.message_type == payload.message_type)
    ):
        raise HTTPException(status_code=409, detail="This fixed email setup already exists. Edit it instead.")
    template = EmailMessageTemplate(
        **payload.model_dump(exclude={"name"}),
        name=FIXED_EMAIL_PURPOSES[payload.message_type],
    )
    db.add(template)
    db.commit()
    db.refresh(template)
    return template


@router.put("/email-messages/{template_id}", response_model=EmailMessageView)
def update_email_message(
    template_id: int,
    payload: EmailMessagePayload,
    _: MembershipManager,
    db: Database,
) -> EmailMessageTemplate:
    template = db.get(EmailMessageTemplate, template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Email message not found")
    template.name = FIXED_EMAIL_PURPOSES.get(template.message_type, template.name)
    template.subject = payload.subject
    template.content = payload.content
    template.sender_email = str(payload.sender_email)
    template.delay_minutes = 0 if template.message_type == "membership_renewal" else payload.delay_minutes
    template.renewal_notice_days = payload.renewal_notice_days
    template.renewal_frequency_days = payload.renewal_frequency_days
    template.is_active = payload.is_active
    template.send_automatically = payload.send_automatically
    db.commit()
    db.refresh(template)
    return template


@router.get("/membership-form", response_model=MembershipFormSettings)
def get_membership_form(_: AdminOnly, db: Database) -> MembershipFormSettings:
    return membership_form_view(db.get(MembershipFormSetting, 1))


@router.put("/membership-form", response_model=MembershipFormSettings)
def update_membership_form(
    payload: MembershipFormSettings,
    _: AdminOnly,
    db: Database,
) -> MembershipFormSettings:
    setting = db.get(MembershipFormSetting, 1)
    setting.title = payload.title
    setting.introduction = payload.introduction
    setting.confirmation = payload.confirmation
    setting.submit_label = payload.submit_label
    setting.is_open = payload.is_open
    setting.sections_json = json.dumps(standardize_membership_sections([section.model_dump() for section in payload.sections]))
    db.commit()
    db.refresh(setting)
    return membership_form_view(setting)


@router.get("/membership-id", response_model=MembershipIdView)
def get_membership_id(_: AdminOnly, db: Database) -> MembershipIdSetting:
    return db.get(MembershipIdSetting, 1)


@router.put("/membership-id", response_model=MembershipIdView)
def update_membership_id(
    payload: MembershipIdPayload,
    _: AdminOnly,
    db: Database,
) -> MembershipIdSetting:
    setting = db.get(MembershipIdSetting, 1)
    for key, value in payload.model_dump().items():
        setattr(setting, key, value)
    db.commit()
    db.refresh(setting)
    return setting


@router.get("/membership-requests", response_model=list[MembershipRequestView])
def list_requests(_: MembershipManager, db: Database) -> list[MembershipRequest]:
    return list(db.scalars(select(MembershipRequest).order_by(MembershipRequest.submitted_at.desc())))


@router.put("/membership-requests/{request_id}", response_model=MembershipRequestView)
def save_request_review(
    request_id: int,
    payload: MembershipReviewSave,
    user: MembershipManager,
    db: Database,
) -> MembershipRequest:
    request = db.get(MembershipRequest, request_id)
    if not request:
        raise HTTPException(status_code=404, detail="Membership request not found")
    if request.is_deleted:
        raise HTTPException(status_code=409, detail="Deleted applications cannot be reviewed")
    request.status = payload.status
    request.review_notes = payload.review_notes
    request.section_reviews_json = json.dumps(payload.section_reviews, separators=(",", ":"))
    db.commit()
    db.refresh(request)
    return request


@router.post("/membership-requests/{request_id}/approve", response_model=MemberView)
def approve_request(
    request_id: int,
    payload: MembershipApproval,
    _: MembershipManager,
    db: Database,
) -> dict:
    request = db.get(MembershipRequest, request_id)
    if not request:
        raise HTTPException(status_code=404, detail="Membership request not found")
    if request.is_deleted:
        raise HTTPException(status_code=409, detail="Deleted applications cannot be approved")
    existing = db.scalar(select(Member).where(Member.request_id == request_id))
    if existing:
        return _member_view(existing, db)
    setting = db.get(MembershipIdSetting, 1)
    member = Member(
        request_id=request.id,
        membership_id=format_membership_id(setting, payload.start_date),
        full_name=request.full_name,
        email=request.email,
        start_date=payload.start_date,
        end_date=add_months(payload.start_date, payload.tenure_months),
        tenure_months=payload.tenure_months,
        region=request.region,
        current_role=request.current_role,
        organization=request.organization,
        pathway=request.pathway,
    )
    request.status = "approved"
    request.payment_status = payload.payment_status
    request.payment_reference = payload.payment_reference
    setting.next_number += 1
    db.add(member)
    if not db.scalar(select(AdminUser).where(AdminUser.username == request.email.lower())):
        db.add(
            AdminUser(
                username=request.email.lower(),
                full_name=request.full_name,
                display_name=request.full_name,
                password_hash=hash_password(f"GNSRL-{member.membership_id}-activate"),
            )
        )
    deliver_configured_message(
        db,
        "membership_approved",
        request.email,
        {
            "full_name": request.full_name,
            "membership_start_date": payload.start_date.isoformat(),
            "membership_id": member.membership_id,
        },
    )
    db.commit()
    db.refresh(member)
    return _member_view(member, db)


@router.post("/membership-requests/{request_id}/reject")
def reject_request(
    request_id: int,
    _: MembershipManager,
    db: Database,
) -> dict[str, str]:
    request = db.get(MembershipRequest, request_id)
    if not request:
        raise HTTPException(status_code=404, detail="Membership request not found")
    if request.is_deleted:
        raise HTTPException(status_code=409, detail="Deleted applications cannot be rejected")
    request.status = "rejected"
    deliver_configured_message(
        db,
        "membership_rejected",
        request.email,
        {
            "full_name": request.full_name,
            "membership_start_date": "",
            "membership_id": "",
        },
    )
    db.commit()
    return {"status": "rejected"}


@router.post("/membership-requests/{request_id}/delete", response_model=MembershipRequestView)
def delete_membership_request(
    request_id: int,
    payload: MembershipRequestDeletionPayload,
    user: MembershipManager,
    db: Database,
) -> MembershipRequest:
    if not user.is_super_admin:
        raise HTTPException(status_code=403, detail="Only the Super Admin can delete applications")
    request = db.get(MembershipRequest, request_id)
    if not request:
        raise HTTPException(status_code=404, detail="Membership request not found")
    request.is_deleted = True
    request.deletion_reason = payload.reason.strip()
    request.deleted_at = datetime.now(UTC)
    request.deleted_by = user.id
    db.commit()
    db.refresh(request)
    return request


@router.get("/members", response_model=list[MemberView])
def list_members(
    user: MembershipManager,
    db: Database,
    expired: bool = False,
    status: str | None = None,
    sort_by: str = "id",
    sort_order: str = "asc",
) -> list[dict]:
    today = date.today()
    if status == "deleted":
        conditions = (Member.is_deleted.is_(True),)
    elif status == "deactivated":
        conditions = (Member.is_deleted.is_(False), Member.is_active.is_(False), Member.end_date >= today)
    elif status == "expired" or expired:
        conditions = (Member.is_deleted.is_(False), Member.end_date < today)
    elif status == "inactive":
        conditions = (or_(Member.is_deleted.is_(True), Member.is_active.is_(False), Member.end_date < today),)
    elif status == "admins":
        if not user.is_super_admin:
            raise HTTPException(status_code=403, detail="Only the Super Admin can view Admin Members")
        conditions = ()
    elif status == "about":
        conditions = (Member.is_deleted.is_(False), Member.is_active.is_(True), Member.end_date >= today, Member.show_on_about.is_(True))
    elif status == "team":
        conditions = (Member.is_deleted.is_(False), Member.is_active.is_(True), Member.end_date >= today, Member.show_on_team.is_(True), Member.show_on_about.is_(False))
    else:
        conditions = (Member.is_deleted.is_(False), Member.is_active.is_(True), Member.end_date >= today)
    sort_column = Member.start_date if sort_by == "date" else Member.membership_id
    order = Member.display_order.asc() if status in {"about", "team"} else sort_column.desc() if sort_order == "desc" else sort_column.asc()
    members = list(db.scalars(select(Member).where(*conditions).order_by(order, Member.id)))
    if status == "admins":
        members = [
            member
            for member in members
            if (linked := _linked_admin_user(member, db)) and (linked.is_super_admin or linked.roles)
        ]
    return [_member_view(member, db) for member in members]


@router.put("/members/{member_id}/email", response_model=MemberView)
def update_member_email(
    member_id: int,
    payload: MemberEmailPayload,
    user: MembershipManager,
    db: Database,
) -> dict:
    if not user.is_super_admin:
        raise HTTPException(status_code=403, detail="Only the Super Admin can change member email addresses")
    member = db.get(Member, member_id)
    if not member or member.is_deleted:
        raise HTTPException(status_code=404, detail="Member not found")
    email = str(payload.email).strip().lower()
    if email == member.email.lower():
        return _member_view(member, db)
    if db.scalar(select(Member.id).where(Member.id != member.id, Member.email == email)):
        raise HTTPException(status_code=409, detail="That email is already used by another member")
    linked_user = _linked_admin_user(member, db)
    user_conflict = db.scalar(
        select(AdminUser.id).where(
            or_(AdminUser.username == email, AdminUser.secondary_email == email),
            AdminUser.id != linked_user.id if linked_user else True,
        )
    )
    if user_conflict:
        raise HTTPException(status_code=409, detail="That email is already linked to another admin user")
    previous_email = member.email
    member.email = email
    request = db.get(MembershipRequest, member.request_id)
    if request:
        request.email = email
    if linked_user:
        if linked_user.username == previous_email:
            linked_user.username = email
        if linked_user.secondary_email == previous_email:
            linked_user.secondary_email = email
    db.commit()
    db.refresh(member)
    return _member_view(member, db)


@router.put("/members/{member_id}/activation", response_model=MemberView)
def update_member_activation(
    member_id: int,
    payload: MemberActivationPayload,
    user: MembershipManager,
    db: Database,
) -> dict:
    if not user.is_super_admin:
        raise HTTPException(status_code=403, detail="Only the Super Admin can change membership activation")
    member = db.get(Member, member_id)
    if not member or member.is_deleted:
        raise HTTPException(status_code=404, detail="Member not found")
    linked_user = _linked_admin_user(member, db)
    if not payload.is_active and linked_user and linked_user.is_super_admin:
        raise HTTPException(status_code=409, detail="The Super Admin account cannot be deactivated here")
    if payload.is_active and member.end_date < date.today():
        raise HTTPException(status_code=409, detail="An expired membership cannot be reactivated")
    member.is_active = payload.is_active
    member.deactivated_at = None if payload.is_active else datetime.now(UTC)
    member.deactivation_reason = "" if payload.is_active else payload.reason.strip()
    if not payload.is_active:
        member.show_on_about = False
        member.show_on_team = False
    if linked_user:
        linked_user.is_active = payload.is_active
        if not payload.is_active:
            db.query(AdminSession).filter(
                AdminSession.user_id == linked_user.id,
                AdminSession.ended_at.is_(None),
            ).update({"ended_at": datetime.now(UTC)}, synchronize_session=False)
    if not payload.is_active:
        deliver_configured_message(
            db,
            "membership_deactivated",
            member.email,
            {
                "full_name": member.full_name,
                "membership_id": member.membership_id,
                "membership_start_date": member.start_date.isoformat(),
                "membership_end_date": member.end_date.isoformat(),
            },
        )
    db.commit()
    db.refresh(member)
    return _member_view(member, db)


@router.delete("/members/{member_id}")
def delete_member(
    member_id: int,
    user: MembershipManager,
    db: Database,
) -> dict[str, str | int]:
    if not user.is_super_admin:
        raise HTTPException(status_code=403, detail="Only the Super Admin can delete member records")
    member = db.get(Member, member_id)
    if not member or member.is_deleted:
        raise HTTPException(status_code=404, detail="Member not found")
    membership_id = member.membership_id
    linked_users = list(
        db.scalars(
            select(AdminUser).where(
                (AdminUser.username == member.email) | (AdminUser.secondary_email == member.email)
            )
        )
    )
    if any(linked_user.is_super_admin for linked_user in linked_users):
        raise HTTPException(status_code=409, detail="The Super Admin account cannot be deleted here")
    member.is_deleted = True
    member.deleted_at = datetime.now(UTC)
    member.deleted_by = user.id
    member.is_active = False
    member.show_on_about = False
    member.show_on_team = False
    for linked_user in linked_users:
        linked_user.roles = []
        linked_user.is_active = False
        db.query(AdminSession).filter(
            AdminSession.user_id == linked_user.id,
            AdminSession.ended_at.is_(None),
        ).update({"ended_at": datetime.now(UTC)}, synchronize_session=False)
    db.commit()
    return {"status": "deleted", "id": member_id, "membership_id": membership_id}


@router.put("/members/{member_id}/profile", response_model=MemberView)
def update_member_profile(
    member_id: int,
    payload: MemberProfilePayload,
    user: MembershipManager,
    db: Database,
) -> dict:
    member = db.get(Member, member_id)
    if not member or member.is_deleted:
        raise HTTPException(status_code=404, detail="Member not found")
    if user.is_master_admin:
        for field, value in payload.model_dump().items():
            target = "research_domains_json" if field == "research_domains" else field
            stored_value = json.dumps(value) if field == "research_domains" else value
            setattr(member, target, stored_value)
        member.profile_draft_json = ""
        member.profile_status = "approved"
    else:
        member.profile_draft_json = json.dumps(payload.model_dump(), separators=(",", ":"))
        member.profile_status = "pending_approval"
    db.commit()
    db.refresh(member)
    return _member_view(member, db)


@router.post("/members/{member_id}/profile/approve", response_model=MemberView)
def approve_member_profile(
    member_id: int,
    user: MembershipManager,
    db: Database,
) -> dict:
    member = db.get(Member, member_id)
    if not member or member.is_deleted:
        raise HTTPException(status_code=404, detail="Member not found")
    if not user.is_master_admin and "member_profiles" not in user.approval_scopes:
        raise HTTPException(status_code=403, detail="Member profile approval authority is required")
    try:
        draft = json.loads(member.profile_draft_json or "{}")
    except (TypeError, ValueError):
        draft = {}
    for field in MemberProfilePayload.model_fields:
        if field in draft:
            target = "research_domains_json" if field == "research_domains" else field
            stored_value = json.dumps(draft[field]) if field == "research_domains" else draft[field]
            setattr(member, target, stored_value)
    member.profile_status = "approved"
    member.profile_draft_json = ""
    db.commit()
    db.refresh(member)
    return _member_view(member, db)
