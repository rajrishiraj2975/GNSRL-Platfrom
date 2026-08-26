"""Admin-managed public contact, partner, social and legal settings."""

import json
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import select

from ..dependencies import CurrentUser, Database
from ..models import (
    AdminUser,
    ContactEnquiry,
    ContactSetting,
    LegalPage,
    LegalPageHistory,
    PartnershipSetting,
    SocialLink,
)
from ..schemas import (
    ContactEnquiryStatus,
    ContactEnquiryView,
    ContactPayload,
    LegalHistoryView,
    LegalPayload,
    LegalView,
    PartnershipSettings,
    SocialPayload,
    SocialView,
)
from ..services.contact import contact_settings_view

router = APIRouter(prefix="/admin", tags=["admin settings"])


def partnership_settings_view(setting: PartnershipSetting, public_only: bool = False) -> PartnershipSettings:
    try:
        partners = json.loads(setting.partners_json)
    except (TypeError, ValueError):
        partners = []
    if public_only:
        partners = [
            item for item in partners if item.get("isVisible") and item.get("name") and item.get("logoUrl")
        ]
    try:
        categories = json.loads(setting.categories_json or "[]")
    except (TypeError, ValueError):
        categories = []
    return PartnershipSettings.model_validate(
        {"isVisible": setting.is_visible, "partners": partners, "categories": categories}
    )


@router.get("/partnerships", response_model=PartnershipSettings, response_model_by_alias=True)
def get_partnerships(_: CurrentUser, db: Database) -> PartnershipSettings:
    return partnership_settings_view(db.get(PartnershipSetting, 1))


@router.put("/partnerships", response_model=PartnershipSettings, response_model_by_alias=True)
def update_partnerships(
    payload: PartnershipSettings,
    _: CurrentUser,
    db: Database,
) -> PartnershipSettings:
    setting = db.get(PartnershipSetting, 1)
    setting.is_visible = payload.is_visible
    setting.partners_json = json.dumps(
        [partner.model_dump(by_alias=True) for partner in payload.partners],
        separators=(",", ":"),
    )
    setting.categories_json = json.dumps(payload.categories, separators=(",", ":"))
    db.commit()
    db.refresh(setting)
    return partnership_settings_view(setting)


@router.get("/contact", response_model=ContactPayload)
def get_contact(_: CurrentUser, db: Database) -> ContactPayload:
    return contact_settings_view(db.get(ContactSetting, 1))


@router.put("/contact", response_model=ContactPayload)
def update_contact(payload: ContactPayload, _: CurrentUser, db: Database) -> ContactPayload:
    setting = db.get(ContactSetting, 1)
    values = payload.model_dump(exclude={"interest_options"})
    for key, value in values.items():
        setattr(setting, key, value)
    setting.interest_options_json = json.dumps(
        [option.model_dump() for option in payload.interest_options],
        separators=(",", ":"),
    )
    db.commit()
    db.refresh(setting)
    return contact_settings_view(setting)


@router.get("/contact-enquiries", response_model=list[ContactEnquiryView])
def get_contact_enquiries(
    _: CurrentUser,
    db: Database,
    status_filter: Literal["new", "in_review", "responded", "archived"] | None = Query(
        default=None,
        alias="status",
    ),
    interest: str = Query(default="", max_length=160),
) -> list[ContactEnquiry]:
    query = select(ContactEnquiry)
    if status_filter:
        query = query.where(ContactEnquiry.status == status_filter)
    if interest.strip():
        query = query.where(ContactEnquiry.area_of_interest == interest.strip())
    return list(db.scalars(query.order_by(ContactEnquiry.submitted_at.desc())))


@router.put("/contact-enquiries/{enquiry_id}", response_model=ContactEnquiryView)
def update_contact_enquiry(
    enquiry_id: int,
    payload: ContactEnquiryStatus,
    _: CurrentUser,
    db: Database,
) -> ContactEnquiry:
    enquiry = db.get(ContactEnquiry, enquiry_id)
    if not enquiry:
        raise HTTPException(status_code=404, detail="Contact enquiry not found")
    enquiry.status = payload.status
    enquiry.reply_text = payload.reply_text
    if payload.status == "responded":
        enquiry.replied_at = datetime.now(UTC)
    db.commit()
    db.refresh(enquiry)
    return enquiry


@router.get("/social", response_model=list[SocialView])
def get_social(_: CurrentUser, db: Database) -> list[SocialLink]:
    return list(db.scalars(select(SocialLink).order_by(SocialLink.platform)))


@router.put("/social/{platform}", response_model=SocialView)
def update_social(
    platform: str,
    payload: SocialPayload,
    _: CurrentUser,
    db: Database,
) -> SocialLink:
    setting = db.get(SocialLink, platform)
    if not setting:
        raise HTTPException(status_code=404, detail="Social platform not found")
    setting.url = payload.url
    setting.is_visible = payload.is_visible
    db.commit()
    db.refresh(setting)
    return setting


@router.get("/legal", response_model=list[LegalView])
def get_legal(_: CurrentUser, db: Database) -> list[LegalPage]:
    return list(db.scalars(select(LegalPage).order_by(LegalPage.slug)))


@router.put("/legal/{slug}", response_model=LegalView)
def update_legal(
    slug: str,
    payload: LegalPayload,
    user: CurrentUser,
    db: Database,
) -> LegalPage:
    page = db.get(LegalPage, slug)
    if not page:
        raise HTTPException(status_code=404, detail="Legal page not found")
    db.add(
        LegalPageHistory(
            slug=page.slug,
            title=page.title,
            content=page.content,
            is_visible=page.is_visible,
            changed_by=user.id,
        )
    )
    page.title = payload.title
    page.content = payload.content
    page.is_visible = payload.is_visible
    db.commit()
    db.refresh(page)
    return page


@router.get("/legal-history", response_model=list[LegalHistoryView])
def legal_history(_: CurrentUser, db: Database) -> list[LegalHistoryView]:
    history = list(db.scalars(select(LegalPageHistory).order_by(LegalPageHistory.changed_at.desc())))
    return [
        LegalHistoryView(
            id=item.id,
            slug=item.slug,
            title=item.title,
            is_visible=item.is_visible,
            changed_at=item.changed_at,
            changed_by_name=(
                db.get(AdminUser, item.changed_by).preferred_name
                if item.changed_by and db.get(AdminUser, item.changed_by)
                else "System"
            ),
        )
        for item in history
    ]
