"""Reference Become a Member form mirrored by the public and Admin applications."""


def field(
    key: str,
    label: str,
    kind: str = "text",
    required: bool = False,
    *,
    placeholder: str = "",
    help_text: str = "",
    options: list[str] | None = None,
    locked: bool = False,
) -> dict:
    return {
        "id": key,
        "label": label,
        "type": kind,
        "required": required,
        "placeholder": placeholder,
        "helpText": help_text,
        "options": options or [],
        "locked": locked,
    }


REFERENCE_MEMBERSHIP_SECTIONS = [
    {
        "id": "basic-information",
        "title": "Basic Information",
        "description": "Your contact details and public professional profiles.",
        "fields": [
            field("first_name", "First Name", required=True, placeholder="Your first name", locked=True),
            field("middle_name", "Middle Name", placeholder="Your middle name"),
            field("last_name", "Last Name", required=True, placeholder="Your last name", locked=True),
            field(
                "preferred_name",
                "Preferred Name / What would you like to be known as?",
                required=True,
                placeholder="Your preferred name",
            ),
            field("email", "E-mail Address", "email", True, placeholder="you@example.com", locked=True),
            field("phone", "Phone Number", required=True, placeholder="+91 00000 00000"),
            field("city", "City", required=True, placeholder="Your city"),
            field("country", "Country", required=True, placeholder="Your country"),
            field("linkedin_url", "LinkedIn Profile", "url", placeholder="https://linkedin.com/in/..."),
            field(
                "portfolio_url", "Portfolio / Website / Other Profile Link", "url", placeholder="https://..."
            ),
        ],
    },
    {
        "id": "qualification-information",
        "title": "Qualification Information",
        "description": "Your education and present academic or professional status.",
        "fields": [
            field(
                "highest_qualification",
                "Highest Qualification",
                "radio",
                True,
                options=[
                    "High School",
                    "Undergraduate, pursuing",
                    "Undergraduate, completed",
                    "Postgraduate, pursuing",
                    "Postgraduate, completed",
                    "PhD / Doctoral researcher",
                    "PhD / Doctorate completed",
                    "Other",
                ],
            ),
            field(
                "field_of_study", "Field of Study", required=True, placeholder="Your principal field of study"
            ),
            field(
                "organization",
                "Institution / University / Organisation",
                required=True,
                placeholder="Institution, university or organisation",
            ),
            field(
                "university_email", "University E-mail ID", "email", placeholder="Optional university e-mail"
            ),
            field(
                "current_professional_status",
                "Current Academic or Professional Status",
                "radio",
                True,
                options=[
                    "Student",
                    "Working professional",
                    "Researcher",
                    "Independent / between roles",
                    "Other",
                ],
            ),
        ],
    },
    {
        "id": "background",
        "title": "Background",
        "description": "Your experience, projects and current skills.",
        "fields": [
            field(
                "professional_experience",
                "Professional Experience",
                "textarea",
                True,
                placeholder="Describe your relevant experience.",
                help_text=(
                    "Mention current or previous work experience, internships, organisational roles, "
                    "or relevant responsibilities."
                ),
            ),
            field(
                "research_experience",
                "Research Experience",
                "textarea",
                placeholder="Optional research experience",
                help_text=(
                    "Mention projects, papers, dissertations, reports, lab work, literature reviews, "
                    "or any research exposure."
                ),
            ),
            field(
                "project_experience",
                "Have you worked on any project, academic, personal, professional, or research based?",
                "radio",
                True,
                options=["Yes", "No"],
            ),
            field(
                "project_description",
                "Briefly describe one project you worked on and your role",
                "textarea",
                True,
                placeholder="Describe one project and your role.",
                help_text="If you answered no, write ‘Not applicable’.",
            ),
            field(
                "skills",
                "Which skills do you currently have?",
                "multiselect",
                True,
                options=[
                    "Research writing",
                    "Literature review",
                    "Data analysis",
                    "AI / Machine Learning",
                    "Biosensing / Biomedical engineering",
                    "Psychology / Behavioural science",
                    "Law / Policy / Ethics",
                    "Genomics / Bioinformatics",
                    "Design / Media / Communication",
                    "Event support",
                    "Project coordination",
                    "Public speaking",
                    "Social media / outreach",
                    "Other",
                ],
            ),
        ],
    },
    {
        "id": "membership-type",
        "title": "Membership Type",
        "description": "The membership and commitment level that best fits you.",
        "fields": [
            field(
                "membership_type",
                "Which membership are you applying for?",
                "radio",
                True,
                options=[
                    "Emerging Research Membership",
                    "Expert Contributor Membership",
                    "Institutional Research Membership",
                    "Not sure yet",
                ],
            ),
            field(
                "involvement_level",
                "What type of involvement are you looking for?",
                "radio",
                True,
                options=[
                    "Light involvement: events, updates, and learning",
                    "Moderate involvement: events, discussions, and occasional contribution",
                    "Active involvement: regular participation in activities, training, and projects",
                ],
            ),
            field(
                "weekly_commitment",
                "How much time can you realistically commit per week?",
                "radio",
                True,
                options=["Less than 2 hours", "2 to 5 hours", "5 to 10 hours", "More than 10 hours"],
            ),
        ],
    },
    {
        "id": "why-gnsrl",
        "title": "Why GNSRL",
        "description": "What you hope to build, learn and contribute through membership.",
        "fields": [
            field(
                "why_join",
                "Why do you want to join GNSRL?",
                "textarea",
                True,
                placeholder="Tell us why GNSRL is relevant to you.",
            ),
            field(
                "membership_goals",
                "What are you primarily looking for from GNSRL membership?",
                "multiselect",
                True,
                options=[
                    "Training and skill development",
                    "Knowledge exchange",
                    "Networking and community",
                    "Research exposure",
                    "Guidance and mentorship",
                    "Events and workshops",
                    "Professional development",
                    "Academic to industry translation",
                    "Interdisciplinary learning",
                ],
            ),
            field(
                "six_month_goals",
                "What specific areas do you want to build in over the next 6 months?",
                "textarea",
                True,
                placeholder="Describe the capabilities or knowledge you want to build.",
            ),
            field(
                "planned_contribution",
                "How do you see yourself contributing to GNSRL?",
                "textarea",
                True,
                placeholder="Describe how you would like to contribute.",
            ),
            field(
                "member_strengths",
                "What would make you a good member of GNSRL?",
                "textarea",
                True,
                placeholder="Share the strengths and perspective you would bring.",
            ),
        ],
    },
    {
        "id": "conduct-history",
        "title": "Criminal History or Misconduct History",
        "description": "A fair and confidential disclosure relevant to a collaborative environment.",
        "fields": [
            field(
                "misconduct_history",
                (
                    "Have you ever been involved in any serious misconduct, disciplinary issue, "
                    "academic misconduct, workplace misconduct, or legal matter that may be relevant "
                    "to a collaborative or professional environment?"
                ),
                "radio",
                True,
                options=["No", "Yes"],
            ),
            field(
                "misconduct_details",
                "If yes, please provide brief details",
                "textarea",
                placeholder="Optional details",
                help_text=(
                    "This information will be reviewed fairly and confidentially. Disclosure does not "
                    "automatically disqualify an applicant."
                ),
            ),
        ],
    },
    {
        "id": "expectation-setting",
        "title": "Expectation Setting",
        "description": "Please confirm each statement before continuing.",
        "fields": [
            field(
                "expectation_membership",
                (
                    "I understand that GNSRL membership is not a job, internship, employment "
                    "opportunity, or guaranteed research role."
                ),
                "checkbox",
                True,
            ),
            field(
                "expectation_opportunities",
                (
                    "I understand that opportunities within GNSRL depend on contribution, consistency, "
                    "suitability, and internal review."
                ),
                "checkbox",
                True,
            ),
            field(
                "expectation_paid",
                "I understand that some memberships, events, training programmes, or workshops may be paid.",
                "checkbox",
                True,
            ),
            field(
                "expectation_conduct",
                "I agree to maintain professional, respectful, and responsible conduct within GNSRL.",
                "checkbox",
                True,
            ),
            field(
                "expectation_revocation",
                (
                    "I understand that GNSRL may reject, pause, or revoke membership if expectations "
                    "or conduct standards are not met."
                ),
                "checkbox",
                True,
            ),
        ],
    },
    {
        "id": "documents",
        "title": "Documents",
        "description": "Provide secure links to the documents needed for review.",
        "fields": [
            field(
                "cv_resume_url",
                "CV / Resume Link",
                "url",
                True,
                placeholder="https://...",
                help_text=(
                    "Provide a viewable link to your CV or resume. PDF is preferred and the source "
                    "file should not exceed 10 MB."
                ),
            ),
            field(
                "profile_photo_url",
                "Profile Photograph Link",
                "url",
                True,
                placeholder="https://...",
                help_text=(
                    "Provide a viewable link to a clear profile photograph. JPG, PNG or WebP is "
                    "preferred and the source file should not exceed 10 MB."
                ),
            ),
        ],
    },
    {
        "id": "final",
        "title": "Final",
        "description": "Choose your communication preference and confirm your declaration.",
        "fields": [
            field(
                "receive_updates",
                (
                    "Would you like to receive updates about GNSRL programmes, events, workshops, "
                    "and opportunities?"
                ),
                "radio",
                True,
                options=["Yes", "No"],
            ),
            field(
                "final_declaration",
                (
                    "I confirm that the information provided in this application is accurate to the "
                    "best of my knowledge."
                ),
                "checkbox",
                True,
            ),
        ],
    },
]
