"""Validated request and response contracts shared by API routers."""

from datetime import date, datetime
from typing import Any, Literal
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator


class ApiModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Credentials(BaseModel):
    username: EmailStr
    password: str = Field(min_length=8, max_length=200)
    terminate_existing: bool = False


class TokenResponse(BaseModel):
    token: str


class RoleCreate(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    description: str = Field(default="", max_length=240)
    permissions: list[str] = Field(default_factory=list)
    approval_scopes: list[str] = Field(default_factory=list)
    max_assignments: int = Field(default=1, ge=0, le=10_000)


class RoleView(ApiModel):
    id: int
    name: str
    description: str
    is_system: bool
    permissions: list[str] = Field(default_factory=list)
    approval_scopes: list[str] = Field(default_factory=list)
    max_assignments: int = 0
    assigned_count: int = 0


class AdminUserCreate(Credentials):
    full_name: str = Field(min_length=2, max_length=180)


class AdminUserView(ApiModel):
    id: int
    username: str
    full_name: str = ""
    display_name: str = ""
    preferred_name: str = "Administrator"
    mobile: str = ""
    secondary_email: str = ""
    is_super_admin: bool = False
    is_master_admin: bool = False
    membership_id: str = ""
    membership_end_date: str = ""
    membership_status: str = "not_linked"
    role_eligible: bool = False
    roles: list[RoleView]
    permissions: list[str] = Field(default_factory=list)
    approval_scopes: list[str] = Field(default_factory=list)


class RoleAssignment(BaseModel):
    role_ids: list[int] = Field(default_factory=list)


class UserProfileUpdate(BaseModel):
    full_name: str = Field(min_length=2, max_length=180)
    mobile: str = Field(default="", max_length=80)
    secondary_email: str = Field(default="", max_length=160)


class UserChangeCreate(BaseModel):
    change_type: Literal["email", "secondary_email", "display_name", "password"]
    value: str = Field(default="", max_length=240)
    current_password: str = Field(default="", max_length=200)


class UserChangeView(ApiModel):
    id: int
    user_id: int
    username: str
    full_name: str
    change_type: str
    proposed_value: str
    status: str
    requested_at: datetime
    reviewed_at: datetime | None = None


class ContactInterestOption(BaseModel):
    id: str = Field(min_length=2, max_length=80, pattern=r"^[a-zA-Z0-9_]+$")
    label: str = Field(min_length=2, max_length=160)
    is_enabled: bool = True


class ContactPayload(BaseModel):
    address: str = Field(default="", max_length=1000)
    mobile: str = Field(default="", max_length=80)
    email: str = Field(default="", max_length=160)
    partnership_email: str = Field(default="", max_length=160)
    membership_email: str = Field(default="", max_length=160)
    response_note: str = Field(default="", max_length=300)
    interest_options: list[ContactInterestOption] = Field(default_factory=list, max_length=40)
    show_address: bool = False
    show_mobile: bool = False
    show_email: bool = False

    @model_validator(mode="after")
    def validate_interest_options(self) -> "ContactPayload":
        identifiers = [option.id for option in self.interest_options]
        if len(identifiers) != len(set(identifiers)):
            raise ValueError("Area of interest IDs must be unique")
        if self.interest_options and not any(option.is_enabled for option in self.interest_options):
            raise ValueError("At least one area of interest must be enabled")
        return self


class ContactEnquiryCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=180)
    mobile: str = Field(min_length=6, max_length=80)
    email: EmailStr
    area_of_interest: str = Field(min_length=2, max_length=160)
    description: str = Field(min_length=10, max_length=5000)
    website: str = Field(default="", max_length=300)


class ContactEnquiryView(ApiModel):
    id: int
    full_name: str
    mobile: str
    email: str
    area_of_interest: str
    description: str
    status: Literal["new", "in_review", "responded", "archived"]
    submitted_at: datetime
    reply_text: str = ""
    replied_at: datetime | None = None


class ContactEnquiryReceipt(BaseModel):
    id: int
    status: str = "received"
    message: str


class ContactEnquiryStatus(BaseModel):
    status: Literal["new", "in_review", "responded", "archived"]
    reply_text: str = Field(default="", max_length=10000)


class SocialPayload(BaseModel):
    platform: str | None = Field(default=None, max_length=24)
    url: str = Field(default="", max_length=500)
    is_visible: bool = False


class SocialView(ApiModel):
    platform: str
    url: str
    is_visible: bool


class LegalPayload(BaseModel):
    slug: str | None = Field(default=None, max_length=80)
    title: str = Field(min_length=2, max_length=160)
    content: str = ""
    is_visible: bool = True


class LegalView(ApiModel):
    slug: str
    title: str
    content: str
    is_visible: bool


class LegalHistoryView(ApiModel):
    id: int
    slug: str
    title: str
    is_visible: bool
    changed_at: datetime
    changed_by_name: str = "System"


class ContentPayload(BaseModel):
    kind: Literal["program", "publication", "insight"]
    header: str = Field(min_length=2, max_length=240)
    image_url: str = Field(default="", max_length=500)
    description: str = ""
    content: str = ""
    external_url: str = Field(default="", max_length=500)
    is_published: bool = True
    workflow_status: Literal["draft", "upcoming", "live", "record", "non_searchable"] = "live"
    is_searchable: bool = True
    scheduled_at: str = Field(default="", max_length=16)
    content_type: Literal["", "interview", "news", "perspective", "update"] = ""
    interview_format: Literal["", "video", "q-and-a"] = ""
    author_name: str = Field(default="", max_length=180)
    author_role: str = Field(default="", max_length=180)
    published_at: str = Field(default="", max_length=10, pattern=r"^(|\d{4}-\d{2}-\d{2})$")
    duration_label: str = Field(default="", max_length=80)
    topic: str = Field(default="", max_length=120)
    is_featured: bool = False
    display_order: int = Field(default=0, ge=0, le=10_000)

    @model_validator(mode="after")
    def validate_content(self) -> "ContentPayload":
        if self.workflow_status in {"live", "record"}:
            self.is_searchable = True
            self.is_published = True
        elif self.workflow_status == "non_searchable":
            self.is_searchable = False
            self.is_published = False
        if self.kind == "publication" and not self.content.strip() and not self.external_url.strip():
            raise ValueError("A publication needs content or an external URL")
        if self.kind == "insight":
            if not self.content_type:
                raise ValueError("Choose an insight content type")
            if self.content_type == "interview" and not self.interview_format:
                raise ValueError("Choose video or written Q&A for an interview")
            if self.content_type == "interview" and self.interview_format == "video":
                video_url = urlparse(self.external_url.strip())
                if video_url.scheme not in {"http", "https"} or not video_url.netloc:
                    raise ValueError("A video interview needs a valid YouTube or external video link")
            if self.content_type != "interview":
                self.interview_format = ""
        else:
            self.content_type = ""
            self.interview_format = ""
            self.author_name = ""
            self.author_role = ""
            self.published_at = ""
            self.duration_label = ""
            self.topic = ""
            self.is_featured = False
            self.display_order = 0
        return self


class ContentView(ApiModel):
    id: int
    kind: str
    slug: str
    header: str
    image_url: str
    description: str
    content: str
    external_url: str
    is_published: bool
    workflow_status: str
    is_searchable: bool
    scheduled_at: str
    content_type: str
    interview_format: str
    author_name: str
    author_role: str
    published_at: str
    duration_label: str
    topic: str
    is_featured: bool
    display_order: int


class PublicContentView(BaseModel):
    id: int
    kind: str
    slug: str
    header: str
    image_url: str
    description: str
    content: str
    external_url: str
    content_type: str
    interview_format: str
    author_name: str
    author_role: str
    published_at: str
    duration_label: str
    topic: str
    is_featured: bool
    display_order: int
    workflow_status: str = "live"
    is_searchable: bool = True
    scheduled_at: str = ""


class UiSettingsPayload(BaseModel):
    password_reveal_seconds: int = Field(default=2, ge=1, le=10)
    density: Literal["compact", "comfortable"] = "compact"
    notifications_enabled: bool = True


class ForgotPasswordPayload(BaseModel):
    username: EmailStr


class ResetPasswordPayload(BaseModel):
    token: str = Field(min_length=20, max_length=500)
    password: str = Field(min_length=8, max_length=200)


class PasswordResetView(BaseModel):
    id: int
    username: str
    status: str
    requested_at: datetime
    reset_at: datetime | None = None
    reviewed_at: datetime | None = None


class MembershipIdPayload(BaseModel):
    prefix: str = Field(min_length=1, max_length=32)
    separator: str = Field(default="-", max_length=3)
    digits: int = Field(default=5, ge=3, le=10)
    include_year: bool = True
    year_digits: Literal[2, 4] = 4
    next_number: int = Field(default=1, ge=1)


class MembershipIdView(MembershipIdPayload):
    pass


class MembershipFormField(BaseModel):
    id: str = Field(min_length=2, max_length=64, pattern=r"^[a-z][a-z0-9_]*$")
    label: str = Field(min_length=2, max_length=240)
    type: Literal["text", "email", "url", "textarea", "select", "radio", "multiselect", "checkbox"] = "text"
    required: bool = False
    placeholder: str = Field(default="", max_length=300)
    helpText: str = Field(default="", max_length=500)
    options: list[str] = Field(default_factory=list, max_length=30)
    locked: bool = False


class MembershipFormSection(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=300)
    fields: list[MembershipFormField] = Field(min_length=1, max_length=20)


class MembershipFormSettings(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    title: str = Field(min_length=2, max_length=160)
    introduction: str = Field(default="", max_length=1200)
    confirmation: str = Field(min_length=2, max_length=1200)
    submit_label: str = Field(alias="submitLabel", min_length=2, max_length=80)
    is_open: bool = Field(alias="isOpen", default=True)
    sections: list[MembershipFormSection] = Field(min_length=1, max_length=12)

    @model_validator(mode="after")
    def validate_fields(self) -> "MembershipFormSettings":
        keys = [field.id for section in self.sections for field in section.fields]
        if len(keys) != len(set(keys)):
            raise ValueError("Form field keys must be unique")
        if "email" not in keys:
            raise ValueError("email is required in the form")
        if "full_name" not in keys and not {"first_name", "last_name"}.issubset(keys):
            raise ValueError("The form needs full_name or both first_name and last_name")
        for section in self.sections:
            for field in section.fields:
                if field.type in {"select", "radio", "multiselect"} and not field.options:
                    raise ValueError(f"{field.id} needs at least one option")
                field.options = [option.strip() for option in field.options if option.strip()]
                field.locked = field.id in {"full_name", "first_name", "last_name", "email"}
        return self


class PartnerEntry(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(min_length=2, max_length=80, pattern=r"^[a-zA-Z0-9_-]+$")
    name: str = Field(min_length=2, max_length=160)
    logo_url: str = Field(alias="logoUrl", default="", max_length=500)
    website_url: str = Field(alias="websiteUrl", default="", max_length=500)
    is_visible: bool = Field(alias="isVisible", default=True)
    category: str = Field(default="", max_length=120)
    start_date: str = Field(alias="startDate", default="", max_length=10)
    end_date: str = Field(alias="endDate", default="", max_length=10)
    status: Literal["existing", "application", "expired"] = "existing"


class PartnershipSettings(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    is_visible: bool = Field(alias="isVisible", default=False)
    partners: list[PartnerEntry] = Field(default_factory=list, max_length=50)
    categories: list[str] = Field(default_factory=list, max_length=40)

    @model_validator(mode="after")
    def validate_unique_partner_ids(self) -> "PartnershipSettings":
        identifiers = [partner.id for partner in self.partners]
        if len(identifiers) != len(set(identifiers)):
            raise ValueError("Partner IDs must be unique")
        return self


class MembershipApplication(BaseModel):
    answers: dict[str, Any] | None = None
    full_name: str | None = Field(default=None, min_length=2, max_length=180)
    email: EmailStr | None = None
    region: str = Field(default="", max_length=160)
    current_role: str = Field(default="", max_length=160)
    organization: str = Field(default="", max_length=200)
    pathway: str = Field(default="Membership", max_length=120)
    statement: str = Field(default="", max_length=5000)


class MembershipAnswerView(ApiModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    key: str = Field(validation_alias="field_key")
    label: str
    value: str


class MembershipRequestView(ApiModel):
    id: int
    full_name: str
    email: str
    region: str
    current_role: str
    organization: str
    pathway: str
    statement: str
    status: str
    payment_status: str
    submitted_at: datetime
    answers: list[MembershipAnswerView] = Field(default_factory=list)
    review_notes: str = ""
    section_reviews: dict[str, bool] = Field(default_factory=dict)
    is_deleted: bool = False
    deletion_reason: str = ""
    deleted_at: datetime | None = None
    deleted_by: int | None = None


class MembershipReviewSave(BaseModel):
    status: Literal["pending", "under_review"] = "under_review"
    review_notes: str = Field(default="", max_length=10000)
    section_reviews: dict[str, bool] = Field(default_factory=dict)


class MembershipRequestDeletionPayload(BaseModel):
    reason: str = Field(min_length=3, max_length=1000)


class MembershipApproval(BaseModel):
    payment_status: Literal["pending", "paid"] = "pending"
    payment_reference: str = Field(default="", max_length=160)
    start_date: date
    tenure_months: int = Field(default=12, ge=1, le=120)


class MemberView(ApiModel):
    id: int
    membership_id: str
    full_name: str
    email: str
    start_date: date
    renewed_on: date | None = None
    end_date: date
    tenure_months: int
    profile_image_url: str = ""
    gnsrl_role: str = ""
    short_bio: str = ""
    linkedin_url: str = ""
    show_on_about: bool = False
    show_on_team: bool = False
    display_order: int = 0
    profile_status: str = "approved"
    mobile: str = ""
    region: str = ""
    current_role: str = ""
    organization: str = ""
    pathway: str = "Membership"
    research_domains: list[str] = Field(default_factory=list)
    is_active: bool = True
    deactivated_at: datetime | None = None
    deactivation_reason: str = ""
    is_deleted: bool = False
    deleted_at: datetime | None = None
    deleted_by: int | None = None
    membership_status: Literal["active", "near_renewal", "expired", "deactivated", "deleted"] = "active"
    admin_user_id: int | None = None
    admin_login_available: bool = False
    admin_login_active: bool = False
    admin_is_super_admin: bool = False
    admin_roles: list[str] = Field(default_factory=list)


class MemberEmailPayload(BaseModel):
    email: EmailStr


class MemberActivationPayload(BaseModel):
    is_active: bool
    reason: str = Field(default="", max_length=1000)

    @model_validator(mode="after")
    def require_deactivation_reason(self) -> "MemberActivationPayload":
        self.reason = self.reason.strip()
        if not self.is_active and len(self.reason) < 3:
            raise ValueError("A deactivation reason is required")
        return self


class MemberProfilePayload(BaseModel):
    profile_image_url: str = Field(default="", max_length=1000)
    gnsrl_role: str = Field(default="", max_length=160)
    short_bio: str = Field(default="", max_length=600)
    linkedin_url: str = Field(default="", max_length=1000)
    show_on_about: bool = False
    show_on_team: bool = False
    display_order: int = Field(default=0, ge=0, le=9999)
    mobile: str = Field(default="", max_length=80)
    region: str = Field(default="", max_length=160)
    current_role: str = Field(default="", max_length=160)
    organization: str = Field(default="", max_length=200)
    pathway: str = Field(default="Membership", max_length=120)
    research_domains: list[str] = Field(default_factory=list, max_length=12)


class EmailMessagePayload(BaseModel):
    message_type: str = Field(default="general", min_length=2, max_length=40, pattern=r"^[a-z][a-z0-9_]+$")
    name: str = Field(min_length=2, max_length=160)
    subject: str = Field(min_length=2, max_length=240)
    content: str = Field(min_length=2, max_length=20_000)
    sender_email: EmailStr
    delay_minutes: int = Field(default=0, ge=0, le=600)
    renewal_notice_days: Literal[30, 45, 60] = 30
    renewal_frequency_days: Literal[1, 3, 5] = 3
    is_active: bool = True
    send_automatically: bool = True

    @model_validator(mode="after")
    def normalize_renewal_delivery(self) -> "EmailMessagePayload":
        if self.message_type == "membership_renewal":
            self.delay_minutes = 0
        return self


class EmailMessageView(ApiModel):
    id: int
    message_type: str
    name: str
    subject: str
    content: str
    sender_email: str
    delay_minutes: int
    renewal_notice_days: int
    renewal_frequency_days: int
    is_active: bool
    send_automatically: bool
    created_at: datetime
    updated_at: datetime


class EmailMessagePurposePayload(BaseModel):
    slug: str = Field(min_length=2, max_length=40, pattern=r"^[a-z][a-z0-9_]+$")
    label: str = Field(min_length=2, max_length=100)
    description: str = Field(default="", max_length=300)
    is_active: bool = True


class EmailMessagePurposeView(ApiModel):
    id: int
    slug: str
    label: str
    description: str
    is_active: bool
    is_system: bool
    created_at: datetime
    updated_at: datetime


class PublicTeamMember(ApiModel):
    id: int
    full_name: str
    profile_image_url: str
    gnsrl_role: str
    short_bio: str
    linkedin_url: str
    display_order: int


class PublicSettings(BaseModel):
    contact: ContactPayload
    legal: list[LegalView]
    social: list[SocialView]
