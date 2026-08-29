"""Idempotent defaults needed by the public website and admin UI."""

import json
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import (
    PACKAGED_PRIMARY_SUPER_ADMIN_EMAIL,
    PACKAGED_PRIMARY_SUPER_ADMIN_NAME,
    PACKAGED_PRIMARY_SUPER_ADMIN_PASSWORD_HASH,
    settings,
)
from .membership_form_reference import REFERENCE_MEMBERSHIP_SECTIONS
from .models import (
    AdminUiSetting,
    AdminUser,
    ContactSetting,
    ContentEntry,
    EmailMessagePurpose,
    EmailMessageTemplate,
    LegalPage,
    Member,
    MembershipFormSetting,
    MembershipIdSetting,
    MembershipRequest,
    PartnershipSetting,
    Role,
    SocialLink,
)
from .security import hash_password

ALL_PERMISSIONS = [
    "membershipRequests",
    "members",
    "membershipForm",
    "membershipId",
    "programs",
    "publications",
    "insights",
    "contactEnquiries",
    "contact",
    "partners",
    "emailMessages",
    "users",
    "roles",
    "permissions",
    "passwordResets",
    "settings",
    "social",
    "legal",
]
ALL_APPROVALS = [
    "membership",
    "member_profiles",
    "partnerships",
    "password_resets",
    "account_changes",
    "programs",
    "publications",
    "insights",
]
SYSTEM_ROLES = (
    ("Master Admin", "Complete delegated administration access.", ALL_PERMISSIONS, ALL_APPROVALS),
    ("Admin", "Legacy complete administration access.", ALL_PERMISSIONS, ALL_APPROVALS),
    (
        "Membership Approver",
        "Review applications and manage members.",
        ["membershipRequests", "members", "membershipForm", "membershipId", "passwordResets"],
        ["membership", "member_profiles", "password_resets"],
    ),
    (
        "Content Editor",
        "Manage programs, publications, insights and public settings.",
        ["programs", "publications", "insights"],
        ["programs", "publications", "insights"],
    ),
)

LEGAL_PAGES = (
    (
        "privacy",
        "Privacy Policy",
        "GNSRL collects only the information needed to respond to enquiries, "
        "review applications and operate research participation services. "
        "Information is used for the purpose for which it was provided, kept "
        "only as long as reasonably necessary and shared only when required "
        "for service delivery, safety or law. Contact GNSRL to request access, "
        "correction or deletion of personal information, subject to applicable obligations.",
    ),
    (
        "terms",
        "Terms of Use",
        "This website provides general information about GNSRL research, "
        "programs, publications and participation opportunities. Content is "
        "provided for education and information and is not medical, legal or "
        "professional advice. Users should respect intellectual property, cite "
        "published work appropriately and avoid misuse of website services or materials.",
    ),
    (
        "accessibility",
        "Accessibility",
        "GNSRL aims to make its digital information understandable, navigable "
        "and usable across devices and assistive technologies. We continue to "
        "improve semantic structure, keyboard access, contrast, text alternatives "
        "and motion preferences. Please contact GNSRL if you encounter an access barrier.",
    ),
)

SOCIAL_PLATFORMS = ("linkedin", "x", "youtube", "instagram")

CONTACT_INTEREST_OPTIONS = [
    {"id": "general", "label": "General enquiry", "is_enabled": True},
    {"id": "research", "label": "Research collaboration", "is_enabled": True},
    {"id": "programs", "label": "Programs", "is_enabled": True},
    {"id": "publications", "label": "Publications", "is_enabled": True},
    {"id": "membership", "label": "Membership", "is_enabled": True},
    {"id": "partnerships", "label": "Partnerships", "is_enabled": True},
    {"id": "institutions", "label": "Institutional engagement", "is_enabled": True},
    {"id": "media", "label": "Media and interviews", "is_enabled": True},
    {"id": "other", "label": "Other", "is_enabled": True},
]

DEFAULT_CONTENT = (
    (
        "program",
        "neurodata-governance",
        "Neurodata Governance",
        "/images/pages/programs/cards/optimized/neurodata-governance-640.webp",
        "Building trusted approaches to how neurological and cognitive data is collected, used and governed.",
        "/domains",
    ),
    (
        "program",
        "ai-biosensing",
        "AI and Biosensing",
        "/images/pages/programs/cards/optimized/ai-biosensing-640.webp",
        "Connecting biosignals, responsible AI and human centred evidence across disciplines.",
        "/domains",
    ),
    (
        "program",
        "digital-psychology",
        "Digital Psychology",
        "/images/pages/programs/cards/optimized/digital-psychology-640.webp",
        "Studying how digital systems shape cognition, behaviour, emotion and wellbeing.",
        "/domains",
    ),
    (
        "program",
        "multiomics-cognitive-health",
        "Multiomics and Cognitive Health",
        "/images/pages/programs/cards/optimized/multiomics-cognitive-health-640.webp",
        "Bringing biological layers together to understand cognition and improve brain health.",
        "/domains",
    ),
    (
        "program",
        "neuro-rights",
        "Neuro Rights",
        "/images/pages/programs/cards/optimized/neuro-rights-640.webp",
        "Advancing cognitive liberty, mental privacy and responsible neurotechnology governance.",
        "/domains",
    ),
    (
        "program",
        "robotics-embodiment",
        "Robotics and Embodiment",
        "/images/pages/programs/cards/optimized/robotics-embodiment-640.webp",
        "Exploring adaptive systems that interact responsibly with people and the physical world.",
        "/domains",
    ),
    (
        "program",
        "public-wellbeing",
        "Public Wellbeing",
        "/images/pages/programs/cards/optimized/public-wellbeing-640.webp",
        "Translating connected research into inclusive outcomes for communities and society.",
        "/research",
    ),
    (
        "program",
        "responsible-innovation-policy",
        "Responsible Innovation and Policy",
        "/images/pages/programs/cards/optimized/responsible-innovation-policy-640.webp",
        "Turning evidence into accountable frameworks for technology, institutions and public policy.",
        "/partnerships",
    ),
    (
        "publication",
        "cognitive-liberty-intelligent-systems",
        "Cognitive Liberty in Intelligent Systems",
        "/images/pages/publications/cards/optimized/cognitive-liberty-640.webp",
        "A connected account of mental privacy, autonomy and human agency in intelligent environments.",
        "",
    ),
    (
        "publication",
        "governing-neurodata-research-systems",
        "Governing Neurodata Across Research Systems",
        "/images/pages/publications/cards/optimized/neurodata-governance-640.webp",
        "Principles for trusted collection, interpretation and governance of neurological data.",
        "",
    ),
    (
        "publication",
        "accountable-ai-biosensing",
        "Accountable AI for Biosensing",
        "/images/pages/publications/cards/optimized/biosensing-accountability-640.webp",
        "How biosignals can support useful inference without weakening consent or accountability.",
        "",
    ),
    (
        "publication",
        "digital-environments-human-wellbeing",
        "Digital Environments and Human Wellbeing",
        "/images/pages/publications/cards/optimized/digital-wellbeing-640.webp",
        "Evidence on how platforms and interfaces influence attention, behaviour and flourishing.",
        "",
    ),
    (
        "publication",
        "multiomics-pathways-cognitive-health",
        "Multiomics Pathways to Cognitive Health",
        "/images/pages/publications/cards/optimized/multiomics-cognitive-health-640.webp",
        "Connecting biological layers to strengthen research into cognition and brain health.",
        "",
    ),
    (
        "publication",
        "robotics-embodiment-human-agency",
        "Robotics, Embodiment and Human Agency",
        "/images/pages/publications/cards/optimized/robotics-human-agency-640.webp",
        "A responsible framework for adaptive systems working alongside people in the physical world.",
        "",
    ),
    (
        "publication",
        "public-trust-emerging-neurotechnology",
        "Public Trust in Emerging Neurotechnology",
        "/images/pages/publications/cards/optimized/public-trust-technology-640.webp",
        "Participation, transparency and public accountability as foundations for responsible innovation.",
        "",
    ),
    (
        "publication",
        "evidence-responsible-policy",
        "From Evidence to Responsible Policy",
        "/images/pages/publications/cards/optimized/evidence-to-policy-640.webp",
        "Translating interdisciplinary research into decisions that improve systems and human outcomes.",
        "",
    ),
)

DEFAULT_INSIGHTS = (
    (
        "cognitive-liberty-in-an-age-of-inference",
        "Cognitive liberty in an age of continuous inference",
        "/images/home/inside-work/optimized/home-inside-work-interviews-1280.webp",
        "A conversation about protecting autonomy when intelligent systems can infer "
        "attention, emotion and intent.",
        "What changes when a system can infer more than a person intentionally shares?\n\n"
        "This conversation explores cognitive liberty, meaningful consent and the governance "
        "choices needed before inference becomes invisible infrastructure.",
        "interview",
        "video",
        "Dr Maya Sen",
        "Neuro Rights Researcher",
        "2026-08-12",
        "24 min",
        "Neuro Rights",
        True,
        1,
    ),
    (
        "building-public-trust-into-biosensing",
        "Building public trust into biosensing research",
        "/images/pages/publications/cards/optimized/biosensing-accountability-1280.webp",
        "Researchers examine how transparency, consent and community participation strengthen "
        "biosensing programs.",
        "Question: What makes biosensing research trustworthy?\n\nAnswer: Trust begins "
        "with understandable consent, visible accountability and meaningful participation "
        "throughout the research lifecycle.",
        "interview",
        "q-and-a",
        "Prof Arjun Mehta",
        "Biosensing Program Lead",
        "2026-08-06",
        "8 min read",
        "AI and Biosensing",
        False,
        2,
    ),
    (
        "new-program-connects-digital-wellbeing-and-policy",
        "New program connects digital wellbeing and policy",
        "/images/pages/programs/cards/optimized/digital-psychology-1280.webp",
        "A new interdisciplinary program will study how platform design influences attention, "
        "behaviour and public wellbeing.",
        "GNSRL is developing a connected program bringing digital psychology, governance and "
        "public interest research into one shared structure.",
        "news",
        "",
        "GNSRL Editorial Team",
        "Program Update",
        "2026-08-01",
        "4 min read",
        "Digital Psychology",
        False,
        3,
    ),
    (
        "why-interdisciplinary-questions-need-shared-language",
        "Why interdisciplinary questions need shared language",
        "/images/home/inside-work/optimized/home-inside-work-open-collaborations-1280.webp",
        "A practical perspective on helping researchers from different fields understand one "
        "another before they design the work.",
        "Shared language does not remove disciplinary depth. It gives different forms of "
        "expertise a reliable place to meet.",
        "perspective",
        "",
        "Leena Kapoor",
        "Research Collaboration Lead",
        "2026-07-26",
        "6 min read",
        "Collaboration",
        False,
        4,
    ),
    (
        "robotics-human-agency-and-everyday-life",
        "Robotics, human agency and everyday life",
        "/images/pages/publications/cards/optimized/robotics-human-agency-1280.webp",
        "An expert conversation about designing embodied systems that support people without "
        "quietly reducing human choice.",
        "Question: When does assistance become control?\n\nAnswer: The distinction depends "
        "on transparency, reversibility and whether a person can meaningfully shape the system "
        "around them.",
        "interview",
        "q-and-a",
        "Dr Sofia Alvarez",
        "Human Robotics Researcher",
        "2026-07-18",
        "10 min read",
        "Robotics and Embodiment",
        False,
        5,
    ),
    (
        "gnsrl-opens-cross-domain-research-dialogue",
        "GNSRL opens a new cross domain research dialogue",
        "/images/home/inside-work/optimized/home-inside-work-featured-project-1280.webp",
        "Researchers, practitioners and institutions will meet around questions that connect "
        "evidence, rights and public value.",
        "The dialogue series creates a regular space for connected questions, responsible "
        "challenge and new research collaboration.",
        "news",
        "",
        "GNSRL Editorial Team",
        "Community News",
        "2026-07-12",
        "3 min read",
        "GNSRL Community",
        False,
        6,
    ),
    (
        "from-neurodata-to-public-value",
        "From neurodata governance to public value",
        "/images/pages/publications/cards/optimized/neurodata-governance-1280.webp",
        "A video conversation tracing how responsible data choices influence research quality "
        "and public confidence.",
        "This interview follows neurodata from collection and classification through "
        "interpretation, stewardship and public accountability.",
        "interview",
        "video",
        "Dr Daniel Okafor",
        "Neurodata Governance Fellow",
        "2026-07-03",
        "19 min",
        "Neurodata Governance",
        False,
        7,
    ),
    (
        "membership-pathways-open-for-emerging-researchers",
        "Membership pathways open for emerging researchers",
        "/images/home/inside-work/optimized/home-inside-work-recent-publications-1280.webp",
        "New participation pathways support learners and early researchers seeking "
        "interdisciplinary experience and guidance.",
        "The pathways connect emerging researchers with learning, mentorship, contribution and "
        "progressively deeper responsibility.",
        "news",
        "",
        "GNSRL Membership Team",
        "Membership Update",
        "2026-06-25",
        "4 min read",
        "Membership",
        False,
        8,
    ),
    (
        "public-roundtable-on-responsible-neurotechnology",
        "Public roundtable advances responsible neurotechnology dialogue",
        "/images/pages/publications/cards/optimized/public-trust-technology-1280.webp",
        "A new roundtable brings researchers, practitioners and communities together around "
        "trust, rights and public value.",
        "The roundtable will connect scientific evidence with lived experience and public "
        "accountability. Its learning will inform future research questions and governance priorities.",
        "update",
        "",
        "GNSRL Editorial Team",
        "Research Update",
        "2026-06-18",
        "3 min read",
        "Responsible Innovation",
        False,
        9,
    ),
)

DEMO_TEAM = (
    (
        "Dr Aanya Mehta",
        "Research Director",
        "Connects neuroscience, responsible technology and public value across GNSRL research.",
    ),
    (
        "Prof Daniel Okafor",
        "Neuro Rights Lead",
        "Examines cognitive liberty, dignity and rights across emerging neurotechnologies.",
    ),
    (
        "Dr Mei Tan",
        "AI and Biosensing Lead",
        "Builds accountable approaches to biosignals, inference and human centred AI.",
    ),
    (
        "Dr Sofia Alvarez",
        "Digital Psychology Lead",
        "Studies how digital environments shape attention, behaviour and wellbeing.",
    ),
    (
        "Dr Arjun Rao",
        "Neurodata Governance Lead",
        "Develops trusted systems for neurological data, consent and public accountability.",
    ),
    (
        "Dr Leila Haddad",
        "Multiomics Research Lead",
        "Connects biological layers to cognition, brain health and responsible research.",
    ),
    (
        "Dr Elias Müller",
        "Robotics and Embodiment Lead",
        "Explores adaptive systems that support human agency in the physical world.",
    ),
    (
        "Priya Nair",
        "Programs and Partnerships Lead",
        "Turns shared questions into collaborative programs with clear societal outcomes.",
    ),
    (
        "Dr Amara Johnson",
        "Cognitive Health Researcher",
        "Connects evidence across cognition, health equity and community wellbeing.",
    ),
    (
        "Lucas Martins",
        "Research Data Specialist",
        "Builds transparent data practices for interdisciplinary research and reuse.",
    ),
    (
        "Fatima Zahra",
        "Policy and Ethics Fellow",
        "Translates complex evidence into ethical and accountable policy choices.",
    ),
    (
        "Noah Williams",
        "Community Research Coordinator",
        "Creates inclusive pathways for participation, dialogue and shared learning.",
    ),
)

DEMO_MEMBER_DETAILS = (
    ("India", "Principal Researcher", ["Neurodata Governance", "Neuro Rights"]),
    ("Nigeria", "Professor of Technology Law", ["Neuro Rights", "Digital Psychology"]),
    ("Singapore", "Biomedical AI Researcher", ["AI and Biosensing", "Neurodata Governance"]),
    ("Spain", "Digital Behaviour Scientist", ["Digital Psychology", "Neuro Rights"]),
    ("India", "Data Governance Researcher", ["Neurodata Governance", "AI and Biosensing"]),
    ("Lebanon", "Life Sciences Researcher", ["Multiomics and Cognitive Health", "AI and Biosensing"]),
    ("Germany", "Robotics Researcher", ["Robotics and Embodiment", "Neuro Rights"]),
    ("India", "Research Programs Strategist", ["Neurodata Governance", "Digital Psychology"]),
    (
        "United States",
        "Cognitive Health Researcher",
        ["Multiomics and Cognitive Health", "Digital Psychology"],
    ),
    ("Brazil", "Research Data Specialist", ["Neurodata Governance", "Multiomics and Cognitive Health"]),
    ("Morocco", "Policy and Ethics Fellow", ["Neuro Rights", "Robotics and Embodiment"]),
    ("United Kingdom", "Community Research Coordinator", ["Digital Psychology", "Robotics and Embodiment"]),
)

DEFAULT_MEMBERSHIP_SECTIONS = [
    {
        "id": "about-you",
        "title": "About you",
        "description": "The contact details we will use throughout the review process.",
        "fields": [
            {
                "id": "full_name",
                "label": "Full name",
                "type": "text",
                "required": True,
                "placeholder": "Your full name",
                "options": [],
                "locked": True,
            },
            {
                "id": "email",
                "label": "E-mail Address",
                "type": "email",
                "required": True,
                "placeholder": "you@example.com",
                "options": [],
                "locked": True,
            },
            {
                "id": "region",
                "label": "Country or region",
                "type": "text",
                "required": True,
                "placeholder": "Country or region",
                "options": [],
                "locked": False,
            },
        ],
    },
    {
        "id": "professional-context",
        "title": "Professional context",
        "description": "Help us understand your present role and experience.",
        "fields": [
            {
                "id": "current_role",
                "label": "Current role",
                "type": "text",
                "required": True,
                "placeholder": "Student, researcher, practitioner, policy professional...",
                "options": [],
                "locked": False,
            },
            {
                "id": "organization",
                "label": "Institution or organization",
                "type": "text",
                "required": False,
                "placeholder": "Optional",
                "options": [],
                "locked": False,
            },
            {
                "id": "experience_level",
                "label": "Research experience",
                "type": "select",
                "required": True,
                "placeholder": "",
                "options": [
                    "Exploring research",
                    "Early career",
                    "Established contributor",
                    "Senior specialist or leader",
                ],
                "locked": False,
            },
        ],
    },
    {
        "id": "membership-intent",
        "title": "Membership intent",
        "description": "Choose a pathway and describe the work that matters to you.",
        "fields": [
            {
                "id": "pathway",
                "label": "Membership pathway",
                "type": "select",
                "required": True,
                "placeholder": "",
                "options": [
                    "Research Trainee",
                    "Research Contributor",
                    "Research Scholar",
                    "Researcher",
                    "Senior Researcher",
                ],
                "locked": False,
            },
            {
                "id": "research_interests",
                "label": "Research interests",
                "type": "textarea",
                "required": True,
                "placeholder": "Which questions, domains or programs interest you?",
                "options": [],
                "locked": False,
            },
            {
                "id": "statement",
                "label": "Why do you want to join GNSRL?",
                "type": "textarea",
                "required": True,
                "placeholder": "Share your motivation and the contribution you hope to make.",
                "options": [],
                "locked": False,
            },
        ],
    },
    {
        "id": "participation",
        "title": "Participation and consent",
        "description": (
            "Set expectations for your participation and confirm responsible use of your information."
        ),
        "fields": [
            {
                "id": "availability",
                "label": "Likely participation",
                "type": "select",
                "required": True,
                "placeholder": "",
                "options": [
                    "Occasional activities",
                    "A few hours each month",
                    "Regular program participation",
                    "Mentorship or leadership",
                ],
                "locked": False,
            },
            {
                "id": "contribution_preferences",
                "label": "Preferred ways to contribute",
                "type": "textarea",
                "required": False,
                "placeholder": (
                    "Research, writing, review, mentorship, events, data, policy or another contribution."
                ),
                "options": [],
                "locked": False,
            },
            {
                "id": "privacy_consent",
                "label": (
                    "I agree that GNSRL may use this information to review and respond to my "
                    "membership application."
                ),
                "type": "checkbox",
                "required": True,
                "placeholder": "",
                "options": [],
                "locked": False,
            },
        ],
    },
]


def ensure_defaults(db: Session) -> None:
    for name, description, permissions, approval_scopes in SYSTEM_ROLES:
        role = db.scalar(select(Role).where(Role.name == name))
        if not role:
            role = Role(name=name, description=description, is_system=True)
            db.add(role)
        role.permissions_json = json.dumps(permissions)
        role.approval_scopes_json = json.dumps(approval_scopes)

    super_admin = db.scalar(
        select(AdminUser).where(AdminUser.is_super_admin.is_(True)).order_by(AdminUser.id)
    )
    if not super_admin:
        super_admin = db.scalar(
            select(AdminUser).where(AdminUser.username == PACKAGED_PRIMARY_SUPER_ADMIN_EMAIL)
        )
        if not super_admin:
            super_admin = AdminUser(
                username=PACKAGED_PRIMARY_SUPER_ADMIN_EMAIL,
                password_hash=PACKAGED_PRIMARY_SUPER_ADMIN_PASSWORD_HASH,
                full_name=PACKAGED_PRIMARY_SUPER_ADMIN_NAME,
                display_name=PACKAGED_PRIMARY_SUPER_ADMIN_NAME,
                is_super_admin=True,
            )
            db.add(super_admin)
        else:
            super_admin.full_name = PACKAGED_PRIMARY_SUPER_ADMIN_NAME
            super_admin.display_name = PACKAGED_PRIMARY_SUPER_ADMIN_NAME
            super_admin.password_hash = PACKAGED_PRIMARY_SUPER_ADMIN_PASSWORD_HASH
            super_admin.is_super_admin = True
    if super_admin:
        master_role = db.scalar(select(Role).where(Role.name == "Master Admin", Role.is_deleted.is_(False)))
        if master_role and master_role not in super_admin.roles:
            super_admin.roles.append(master_role)

    contact = db.get(ContactSetting, 1)
    if not contact:
        db.add(
            ContactSetting(
                id=1,
                response_note="We usually respond within 3 to 5 working days.",
                interest_options_json=json.dumps(CONTACT_INTEREST_OPTIONS),
            )
        )
    elif not contact.interest_options_json or contact.interest_options_json == "[]":
        contact.interest_options_json = json.dumps(CONTACT_INTEREST_OPTIONS)
        if not contact.response_note:
            contact.response_note = "We usually respond within 3 to 5 working days."
    if not db.get(MembershipIdSetting, 1):
        db.add(MembershipIdSetting(id=1))
    if not db.get(AdminUiSetting, 1):
        db.add(AdminUiSetting(id=1, password_reveal_seconds=2, density="compact", notifications_enabled=True))
    if not db.get(PartnershipSetting, 1):
        db.add(PartnershipSetting(id=1, is_visible=False, partners_json="[]"))
    membership_form = db.get(MembershipFormSetting, 1)
    membership_intro = (
        "Complete each section so the GNSRL team can understand your background, interests and "
        "preferred level of participation."
    )
    if not membership_form:
        db.add(
            MembershipFormSetting(
                id=1,
                title="Become a GNSRL Member",
                introduction=membership_intro,
                confirmation=(
                    "Thank you. Your membership application has been received and will be reviewed by "
                    "the GNSRL team."
                ),
                submit_label="Submit Membership Application",
                is_open=True,
                sections_json=json.dumps(REFERENCE_MEMBERSHIP_SECTIONS),
            )
        )
    else:
        try:
            existing_section_ids = [
                section.get("id") for section in json.loads(membership_form.sections_json)
            ]
        except (TypeError, ValueError, json.JSONDecodeError):
            existing_section_ids = []
        if existing_section_ids == [
            "about-you",
            "professional-context",
            "membership-intent",
            "participation",
        ]:
            membership_form.title = "Become a GNSRL Member"
            membership_form.introduction = membership_intro
            membership_form.confirmation = (
                "Thank you. Your membership application has been received and will be reviewed by "
                "the GNSRL team."
            )
            membership_form.submit_label = "Submit Membership Application"
            membership_form.sections_json = json.dumps(REFERENCE_MEMBERSHIP_SECTIONS)

    email_purpose_defaults = (
        ("general", "General Enquire", "Sent after the public contact form is submitted."),
        ("membership_approved", "Membership Approved", "Sent after a membership application is approved."),
        (
            "membership_rejected",
            "Membership Rejected",
            "Sent after a membership application is not approved.",
        ),
        (
            "membership_renewal",
            "Membership Renewal",
            "Sent before membership renewal and repeated at the configured interval.",
        ),
        ("membership_deactivated", "Membership Deactivated", "Sent when a membership is deactivated."),
    )
    for slug, label, description in email_purpose_defaults:
        purpose = db.scalar(select(EmailMessagePurpose).where(EmailMessagePurpose.slug == slug))
        if not purpose:
            db.add(
                EmailMessagePurpose(
                    slug=slug,
                    label=label,
                    description=description,
                    is_active=True,
                    is_system=True,
                )
            )
        else:
            purpose.label = label
            purpose.description = description
            purpose.is_active = True
            purpose.is_system = True
            purpose.is_deleted = False
    db.flush()

    email_defaults = (
        (
            "general",
            "General Enquire",
            "We received your GNSRL enquiry",
            (
                "Dear {full_name},\n\nThank you for contacting GNSRL about {area_of_interest}. "
                "Your enquiry has been received and our team will respond using the contact details "
                "you provided.\n\nGNSRL Team"
            ),
        ),
        (
            "membership_approved",
            "Membership Approved",
            "Welcome to GNSRL · {membership_id}",
            (
                "Dear {full_name},\n\nYour GNSRL membership has been approved.\n\n"
                "Membership ID: {membership_id}\nMembership start date: {membership_start_date}\n\n"
                "Welcome to the GNSRL community.\n\nGNSRL Membership Team"
            ),
        ),
        (
            "membership_rejected",
            "Membership Rejected",
            "Your GNSRL membership application",
            (
                "Dear {full_name},\n\nThank you for your interest in GNSRL. After review, we are "
                "unable to approve your membership application at this time.\n\n"
                "GNSRL Membership Team"
            ),
        ),
        (
            "membership_renewal",
            "Membership Renewal",
            "Your GNSRL membership renewal is approaching · {membership_id}",
            (
                "Dear {full_name},\n\nYour GNSRL membership is due for renewal in "
                "{renewal_days_remaining} days.\n\nMembership ID: {membership_id}\n"
                "Membership end date: {membership_end_date}\n\nPlease complete your renewal to "
                "continue with the GNSRL community.\n\nGNSRL Membership Team"
            ),
        ),
        (
            "membership_deactivated",
            "Membership Deactivated",
            "Your GNSRL membership status · {membership_id}",
            (
                "Dear {full_name},\n\nYour GNSRL membership {membership_id} has been deactivated. "
                "Please contact the GNSRL Membership Team if you need clarification or assistance.\n\n"
                "GNSRL Membership Team"
            ),
        ),
    )
    for message_type, name, subject, content in email_defaults:
        purpose = db.scalar(select(EmailMessagePurpose).where(EmailMessagePurpose.slug == message_type))
        template = db.scalar(
            select(EmailMessageTemplate).where(EmailMessageTemplate.message_type == message_type)
        )
        if purpose and not purpose.is_deleted and not template:
            db.add(
                EmailMessageTemplate(
                    message_type=message_type,
                    name=name,
                    subject=subject,
                    content=content,
                    sender_email=settings.reset_email_from or (contact.email if contact else ""),
                    delay_minutes=0,
                    is_active=True,
                )
            )
        elif template:
            template.name = name
            if not template.sender_email:
                template.sender_email = settings.reset_email_from or (contact.email if contact else "")

    for slug, title, content in LEGAL_PAGES:
        if not db.get(LegalPage, slug):
            db.add(LegalPage(slug=slug, title=title, content=content))
    for platform in SOCIAL_PLATFORMS:
        if not db.get(SocialLink, platform):
            db.add(SocialLink(platform=platform, is_visible=True))
    for kind, slug, header, image_url, description, external_url in DEFAULT_CONTENT:
        exists = db.scalar(select(ContentEntry).where(ContentEntry.slug == slug))
        if not exists:
            db.add(
                ContentEntry(
                    kind=kind,
                    slug=slug,
                    header=header,
                    image_url=image_url,
                    description=description,
                    content=(f"{header} is part of the managed GNSRL {kind} portfolio."),
                    external_url=external_url,
                    is_published=True,
                )
            )
    for (
        slug,
        header,
        image_url,
        description,
        content,
        content_type,
        interview_format,
        author_name,
        author_role,
        published_at,
        duration_label,
        topic,
        is_featured,
        display_order,
    ) in DEFAULT_INSIGHTS:
        exists = db.scalar(select(ContentEntry).where(ContentEntry.slug == slug))
        if not exists:
            db.add(
                ContentEntry(
                    kind="insight",
                    slug=slug,
                    header=header,
                    image_url=image_url,
                    description=description,
                    content=content,
                    external_url="",
                    is_published=True,
                    content_type=content_type,
                    interview_format=interview_format,
                    author_name=author_name,
                    author_role=author_role,
                    published_at=published_at,
                    duration_label=duration_label,
                    topic=topic,
                    is_featured=is_featured,
                    display_order=display_order,
                )
            )
    for order, (full_name, role, bio) in enumerate(DEMO_TEAM, start=1):
        region, current_role, domains = DEMO_MEMBER_DETAILS[order - 1]
        email = f"demo.team{order:02d}@gnsrl.local"
        request = db.scalar(select(MembershipRequest).where(MembershipRequest.email == email))
        if not request:
            request = MembershipRequest(
                full_name=full_name,
                email=email,
                region=region,
                current_role=current_role,
                organization="GNSRL",
                pathway="Research Contributor",
                statement=bio,
                status="approved",
                payment_status="waived",
            )
            db.add(request)
            db.flush()
        member = db.scalar(select(Member).where(Member.request_id == request.id))
        image_url = f"/images/admin/team/demo-team-{order:02d}.webp"
        if not member:
            member = Member(
                request_id=request.id,
                membership_id=f"DEMO-GNSRL-{order:04d}",
                full_name=full_name,
                email=email,
                start_date=date(2026, 1, 1),
                end_date=date(2035, 12, 31),
                tenure_months=120,
                gnsrl_role=role,
                short_bio=bio,
                show_on_about=order <= 8,
                show_on_team=True,
                display_order=order,
                profile_image_url=image_url,
                region=region,
                current_role=current_role,
                organization="GNSRL",
                pathway="Research Contributor",
                research_domains_json=json.dumps(domains),
            )
            db.add(member)
        else:
            member.profile_image_url = member.profile_image_url or image_url
            member.gnsrl_role = member.gnsrl_role or role
            member.short_bio = member.short_bio or bio
            member.region = member.region or region
            member.current_role = member.current_role or current_role
            member.organization = member.organization or "GNSRL"
            member.pathway = member.pathway or "Research Contributor"
            if not member.research_domains_json or member.research_domains_json == "[]":
                member.research_domains_json = json.dumps(domains)
        demo_user = db.scalar(select(AdminUser).where(AdminUser.username == email))
        if not demo_user:
            db.add(
                AdminUser(
                    username=email,
                    full_name=full_name,
                    display_name=full_name,
                    password_hash=hash_password(f"GNSRL-Demo-{order:02d}"),
                    is_active=True,
                )
            )
    db.commit()
