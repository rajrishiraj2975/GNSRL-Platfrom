"""Unauthenticated website settings, content and applications."""

import json
from datetime import date
from time import monotonic
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select

from ..dependencies import Database
from ..models import (
    ContactEnquiry,
    ContactSetting,
    ContentEntry,
    LegalPage,
    Member,
    MembershipFormSetting,
    MembershipRequest,
    MembershipRequestAnswer,
    PartnershipSetting,
    SocialLink,
)
from ..schemas import (
    ContactEnquiryCreate,
    ContactEnquiryReceipt,
    LegalView,
    MembershipApplication,
    MembershipFormSettings,
    MembershipRequestView,
    PartnershipSettings,
    PublicContentView,
    PublicSettings,
    PublicTeamMember,
    SocialView,
)
from ..services.contact import contact_settings_view, enabled_interest_labels
from ..services.email_messages import deliver_configured_message
from ..services.membership_forms import membership_form_view, normalize_membership_answers

router = APIRouter(prefix="/public", tags=["public website"])
_contact_attempts: dict[str, list[float]] = {}


def enforce_contact_rate_limit(request: Request) -> None:
    address = request.client.host if request.client else "unknown"
    now = monotonic()
    recent = [attempt for attempt in _contact_attempts.get(address, []) if now - attempt < 900]
    if len(recent) >= 5:
        raise HTTPException(status_code=429, detail="Please wait before sending another enquiry")
    recent.append(now)
    _contact_attempts[address] = recent


@router.get("/team-members", response_model=list[PublicTeamMember])
def public_team_members(
    db: Database,
    placement: Literal["about", "team"] = "team",
    limit: int = Query(default=1000, ge=1, le=1000),
) -> list[Member]:
    visibility = Member.show_on_about if placement == "about" else Member.show_on_team
    maximum = min(limit, 8) if placement == "about" else limit
    return list(
        db.scalars(
            select(Member)
            .where(
                visibility.is_(True),
                Member.is_deleted.is_(False),
                Member.is_active.is_(True),
                Member.end_date >= date.today(),
            )
            .order_by(Member.display_order, Member.full_name)
            .limit(maximum)
        )
    )


def public_partnership_settings(setting: PartnershipSetting) -> PartnershipSettings:
    try:
        partners = json.loads(setting.partners_json)
    except (TypeError, ValueError):
        partners = []
    visible_partners = [
        item for item in partners if item.get("isVisible") and item.get("name") and item.get("logoUrl")
    ]
    return PartnershipSettings.model_validate({"isVisible": setting.is_visible, "partners": visible_partners})


@router.get(
    "/partnerships",
    response_model=PartnershipSettings,
    response_model_by_alias=True,
    response_model_exclude={"categories"},
)
def public_partnerships(db: Database) -> PartnershipSettings:
    return public_partnership_settings(db.get(PartnershipSetting, 1))


def public_content_view(entry: ContentEntry) -> PublicContentView:
    return PublicContentView.model_validate(entry, from_attributes=True)


@router.get("/settings", response_model=PublicSettings)
def public_settings(db: Database) -> PublicSettings:
    contact = contact_settings_view(db.get(ContactSetting, 1))
    legal = list(db.scalars(select(LegalPage).where(LegalPage.is_visible.is_(True)).order_by(LegalPage.slug)))
    social_query = select(SocialLink).where(SocialLink.is_visible.is_(True)).order_by(SocialLink.platform)
    social = list(db.scalars(social_query))
    return PublicSettings(
        contact=contact,
        legal=[LegalView.model_validate(page) for page in legal],
        social=[SocialView.model_validate(link) for link in social],
    )


@router.post(
    "/contact-enquiries",
    response_model=ContactEnquiryReceipt,
    status_code=status.HTTP_201_CREATED,
)
def submit_contact_enquiry(
    payload: ContactEnquiryCreate,
    request: Request,
    db: Database,
) -> ContactEnquiryReceipt:
    if payload.website:
        return ContactEnquiryReceipt(id=0, message="Your enquiry has been received")
    enforce_contact_rate_limit(request)
    setting = db.get(ContactSetting, 1)
    if payload.area_of_interest not in enabled_interest_labels(setting):
        raise HTTPException(status_code=422, detail="Area of interest is invalid")
    enquiry = ContactEnquiry(
        full_name=payload.full_name.strip(),
        mobile=payload.mobile.strip(),
        email=str(payload.email),
        area_of_interest=payload.area_of_interest,
        description=payload.description.strip(),
    )
    db.add(enquiry)
    deliver_configured_message(
        db,
        "general",
        enquiry.email,
        {
            "full_name": enquiry.full_name,
            "email": enquiry.email,
            "mobile": enquiry.mobile,
            "area_of_interest": enquiry.area_of_interest,
            "description": enquiry.description,
        },
    )
    db.commit()
    db.refresh(enquiry)
    return ContactEnquiryReceipt(
        id=enquiry.id,
        message="Your enquiry has reached GNSRL",
    )


@router.get("/legal/{slug}", response_model=LegalView)
def public_legal(slug: str, db: Database) -> LegalPage:
    page = db.scalar(select(LegalPage).where(LegalPage.slug == slug, LegalPage.is_visible.is_(True)))
    if not page:
        raise HTTPException(status_code=404, detail="Legal page not found")
    return page


@router.get("/content", response_model=list[PublicContentView])
def public_content(
    db: Database,
    kind: str = Query(pattern="^(program|publication|insight)$"),
    limit: int = Query(default=8, ge=1, le=100),
    search: str = Query(default="", max_length=120),
) -> list[PublicContentView]:
    normalized_search = search.strip()
    public_statuses = ["live", "record"] if normalized_search else ["live"]
    query = select(ContentEntry).where(
        ContentEntry.kind == kind,
        ContentEntry.is_published.is_(True),
        ContentEntry.workflow_status.in_(public_statuses),
    )
    if kind == "insight":
        query = query.where(
            or_(ContentEntry.interview_format != "video", func.trim(ContentEntry.external_url) != "")
        )
    if normalized_search:
        pattern = f"%{search.strip()}%"
        query = query.where(
            or_(
                ContentEntry.header.ilike(pattern),
                ContentEntry.description.ilike(pattern),
                ContentEntry.topic.ilike(pattern),
                ContentEntry.author_name.ilike(pattern),
            )
        )
    ordering = (
        (ContentEntry.is_featured.desc(), ContentEntry.published_at.desc(), ContentEntry.display_order)
        if kind == "insight"
        else (ContentEntry.created_at.desc(),)
    )
    effective_limit = limit if normalized_search else min(limit, 8)
    entries = db.scalars(query.order_by(*ordering).limit(effective_limit))
    return [public_content_view(entry) for entry in entries]


@router.get("/content/{slug}", response_model=PublicContentView)
def public_content_detail(slug: str, db: Database) -> PublicContentView:
    entry = db.scalar(
        select(ContentEntry).where(
            ContentEntry.slug == slug,
            ContentEntry.is_published.is_(True),
            ContentEntry.workflow_status.in_(["live", "record"]),
            or_(ContentEntry.interview_format != "video", func.trim(ContentEntry.external_url) != ""),
        )
    )
    if not entry:
        raise HTTPException(status_code=404, detail="Content not found")
    return public_content_view(entry)


@router.get("/membership-form", response_model=MembershipFormSettings)
def public_membership_form(db: Database) -> MembershipFormSettings:
    return membership_form_view(db.get(MembershipFormSetting, 1))


@router.post(
    "/membership-requests",
    response_model=MembershipRequestView,
    status_code=status.HTTP_201_CREATED,
)
def submit_membership(payload: MembershipApplication, db: Database) -> MembershipRequest:
    if payload.answers is None:
        if not payload.full_name or not payload.email:
            raise HTTPException(status_code=422, detail="Full name and email address are required")
        request = MembershipRequest(
            full_name=payload.full_name,
            email=str(payload.email),
            region=payload.region,
            current_role=payload.current_role,
            organization=payload.organization,
            pathway=payload.pathway,
            statement=payload.statement,
        )
        db.add(request)
        db.commit()
        db.refresh(request)
        return request

    form = membership_form_view(db.get(MembershipFormSetting, 1))
    if not form.is_open:
        raise HTTPException(status_code=403, detail="Membership applications are currently closed")
    answers = normalize_membership_answers(payload.answers, form)
    answer_values = {answer["key"]: answer["value"] for answer in answers}
    request = MembershipRequest(
        full_name=answer_values["_derived_full_name"],
        email=answer_values["email"],
        region=answer_values.get("region", "") or answer_values.get("country", ""),
        current_role=answer_values.get("current_role", "")
        or answer_values.get("current_professional_status", ""),
        organization=answer_values.get("organization", ""),
        pathway=answer_values.get("pathway", "") or answer_values.get("membership_type", "") or "Membership",
        statement=answer_values.get("statement", "") or answer_values.get("why_join", ""),
        answers=[
            MembershipRequestAnswer(field_key=answer["key"], label=answer["label"], value=answer["value"])
            for answer in answers
            if answer["key"] != "_derived_full_name"
        ],
    )
    db.add(request)
    db.commit()
    db.refresh(request)
    return request
