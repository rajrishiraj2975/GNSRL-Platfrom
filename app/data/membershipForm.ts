export type MembershipFieldType = "text" | "email" | "url" | "textarea" | "select" | "radio" | "multiselect" | "checkbox";

export type MembershipFormField = {
  id: string;
  label: string;
  type: MembershipFieldType;
  required: boolean;
  placeholder?: string;
  helpText?: string;
  options?: string[];
  locked?: boolean;
};

export type MembershipFormSection = {
  id: string;
  title: string;
  description: string;
  fields: MembershipFormField[];
};

export type MembershipFormSettings = {
  title: string;
  introduction: string;
  confirmation: string;
  submitLabel: string;
  isOpen: boolean;
  sections: MembershipFormSection[];
};

export const standardizeMembershipFieldLabel = (label: string) => label
  .replace(/\bemail\b/gi, "E-mail")
  .replace(/GNSRL designation/gi, "GNSRL Designation");

export const standardizeMembershipFormSections = (sections: MembershipFormSection[]) => sections.map((section) => ({
  ...section,
  fields: section.fields.map((field) => ({ ...field, label: standardizeMembershipFieldLabel(field.label) })),
}));

const compactSectionTabLabels: Record<string, string> = {
  "Basic Information": "Basics",
  "Qualification Information": "Qualifications",
  "Membership Type": "Membership",
  "Criminal History or Misconduct History": "Conduct",
  "Expectation Setting": "Expectations",
};

export const membershipSectionTabLabel = (title: string) => compactSectionTabLabels[title] || title;

export const membershipPathways = [
  "Emerging Research Membership",
  "Expert Contributor Membership",
  "Institutional Research Membership",
] as const;

export const membershipApplicationPathways = [...membershipPathways, "Not sure yet"] as const;

export const legacyMembershipSectionIds = ["about-you", "professional-context", "membership-intent", "participation"] as const;

export const defaultMembershipForm: MembershipFormSettings = {
  title: "Become a GNSRL Member",
  introduction: "Complete each section so the GNSRL team can understand your background, interests and preferred level of participation.",
  confirmation: "Thank you. Your membership application has been received and will be reviewed by the GNSRL team.",
  submitLabel: "Submit Membership Application",
  isOpen: true,
  sections: [
    {
      id: "basic-information",
      title: "Basic Information",
      description: "Your contact details and public professional profiles.",
      fields: [
        { id: "first_name", label: "First Name", type: "text", required: true, placeholder: "Your first name", locked: true },
        { id: "middle_name", label: "Middle Name", type: "text", required: false, placeholder: "Your middle name" },
        { id: "last_name", label: "Last Name", type: "text", required: true, placeholder: "Your last name", locked: true },
        { id: "preferred_name", label: "Preferred Name / What would you like to be known as?", type: "text", required: true, placeholder: "Your preferred name" },
        { id: "email", label: "E-mail Address", type: "email", required: true, placeholder: "you@example.com", locked: true },
        { id: "phone", label: "Phone Number", type: "text", required: true, placeholder: "+91 00000 00000" },
        { id: "city", label: "City", type: "text", required: true, placeholder: "Your city" },
        { id: "country", label: "Country", type: "text", required: true, placeholder: "Your country" },
        { id: "linkedin_url", label: "LinkedIn Profile", type: "url", required: false, placeholder: "https://linkedin.com/in/..." },
        { id: "portfolio_url", label: "Portfolio / Website / Other Profile Link", type: "url", required: false, placeholder: "https://..." },
      ],
    },
    {
      id: "qualification-information",
      title: "Qualification Information",
      description: "Your education and present academic or professional status.",
      fields: [
        { id: "highest_qualification", label: "Highest Qualification", type: "radio", required: true, options: ["High School", "Undergraduate, pursuing", "Undergraduate, completed", "Postgraduate, pursuing", "Postgraduate, completed", "PhD / Doctoral researcher", "PhD / Doctorate completed", "Other"] },
        { id: "field_of_study", label: "Field of Study", type: "text", required: true, placeholder: "Your principal field of study" },
        { id: "organization", label: "Institution / University / Organisation", type: "text", required: true, placeholder: "Institution, university or organisation" },
        { id: "university_email", label: "University E-mail ID", type: "email", required: false, placeholder: "Optional university e-mail" },
        { id: "current_professional_status", label: "Current Academic or Professional Status", type: "radio", required: true, options: ["Student", "Working professional", "Researcher", "Independent / between roles", "Other"] },
      ],
    },
    {
      id: "background",
      title: "Background",
      description: "Your experience, projects and current skills.",
      fields: [
        { id: "professional_experience", label: "Professional Experience", type: "textarea", required: true, placeholder: "Describe your relevant experience.", helpText: "Mention current or previous work experience, internships, organisational roles, or relevant responsibilities." },
        { id: "research_experience", label: "Research Experience", type: "textarea", required: false, placeholder: "Optional research experience", helpText: "Mention projects, papers, dissertations, reports, lab work, literature reviews, or any research exposure." },
        { id: "project_experience", label: "Have you worked on any project, academic, personal, professional, or research based?", type: "radio", required: true, options: ["Yes", "No"] },
        { id: "project_description", label: "Briefly describe one project you worked on and your role", type: "textarea", required: true, placeholder: "Describe one project and your role.", helpText: "If you answered no, write ‘Not applicable’." },
        { id: "skills", label: "Which skills do you currently have?", type: "multiselect", required: true, options: ["Research writing", "Literature review", "Data analysis", "AI / Machine Learning", "Biosensing / Biomedical engineering", "Psychology / Behavioural science", "Law / Policy / Ethics", "Genomics / Bioinformatics", "Design / Media / Communication", "Event support", "Project coordination", "Public speaking", "Social media / outreach", "Other"] },
      ],
    },
    {
      id: "membership-type",
      title: "Membership Type",
      description: "The membership and commitment level that best fits you.",
      fields: [
        { id: "membership_type", label: "Which membership are you applying for?", type: "radio", required: true, options: [...membershipApplicationPathways] },
        { id: "involvement_level", label: "What type of involvement are you looking for?", type: "radio", required: true, options: ["Light involvement: events, updates, and learning", "Moderate involvement: events, discussions, and occasional contribution", "Active involvement: regular participation in activities, training, and projects"] },
        { id: "weekly_commitment", label: "How much time can you realistically commit per week?", type: "radio", required: true, options: ["Less than 2 hours", "2 to 5 hours", "5 to 10 hours", "More than 10 hours"] },
      ],
    },
    {
      id: "why-gnsrl",
      title: "Why GNSRL",
      description: "What you hope to build, learn and contribute through membership.",
      fields: [
        { id: "why_join", label: "Why do you want to join GNSRL?", type: "textarea", required: true, placeholder: "Tell us why GNSRL is relevant to you." },
        { id: "membership_goals", label: "What are you primarily looking for from GNSRL membership?", type: "multiselect", required: true, options: ["Training and skill development", "Knowledge exchange", "Networking and community", "Research exposure", "Guidance and mentorship", "Events and workshops", "Professional development", "Academic to industry translation", "Interdisciplinary learning"] },
        { id: "six_month_goals", label: "What specific areas do you want to build in over the next 6 months?", type: "textarea", required: true, placeholder: "Describe the capabilities or knowledge you want to build." },
        { id: "planned_contribution", label: "How do you see yourself contributing to GNSRL?", type: "textarea", required: true, placeholder: "Describe how you would like to contribute." },
        { id: "member_strengths", label: "What would make you a good member of GNSRL?", type: "textarea", required: true, placeholder: "Share the strengths and perspective you would bring." },
      ],
    },
    {
      id: "conduct-history",
      title: "Criminal History or Misconduct History",
      description: "A fair and confidential disclosure relevant to a collaborative environment.",
      fields: [
        { id: "misconduct_history", label: "Have you ever been involved in any serious misconduct, disciplinary issue, academic misconduct, workplace misconduct, or legal matter that may be relevant to a collaborative or professional environment?", type: "radio", required: true, options: ["No", "Yes"] },
        { id: "misconduct_details", label: "If yes, please provide brief details", type: "textarea", required: false, placeholder: "Optional details", helpText: "This information will be reviewed fairly and confidentially. Disclosure does not automatically disqualify an applicant." },
      ],
    },
    {
      id: "expectation-setting",
      title: "Expectation Setting",
      description: "Please confirm each statement before continuing.",
      fields: [
        { id: "expectation_membership", label: "I understand that GNSRL membership is not a job, internship, employment opportunity, or guaranteed research role.", type: "checkbox", required: true },
        { id: "expectation_opportunities", label: "I understand that opportunities within GNSRL depend on contribution, consistency, suitability, and internal review.", type: "checkbox", required: true },
        { id: "expectation_paid", label: "I understand that some memberships, events, training programmes, or workshops may be paid.", type: "checkbox", required: true },
        { id: "expectation_conduct", label: "I agree to maintain professional, respectful, and responsible conduct within GNSRL.", type: "checkbox", required: true },
        { id: "expectation_revocation", label: "I understand that GNSRL may reject, pause, or revoke membership if expectations or conduct standards are not met.", type: "checkbox", required: true },
      ],
    },
    {
      id: "documents",
      title: "Documents",
      description: "Provide secure links to the documents needed for review.",
      fields: [
        { id: "cv_resume_url", label: "CV / Resume Link", type: "url", required: true, placeholder: "https://...", helpText: "Provide a viewable link to your CV or resume. PDF is preferred and the source file should not exceed 10 MB." },
        { id: "profile_photo_url", label: "Profile Photograph Link", type: "url", required: true, placeholder: "https://...", helpText: "Provide a viewable link to a clear profile photograph. JPG, PNG or WebP is preferred and the source file should not exceed 10 MB." },
      ],
    },
    {
      id: "final",
      title: "Final",
      description: "Choose your communication preference and confirm your declaration.",
      fields: [
        { id: "receive_updates", label: "Would you like to receive updates about GNSRL programmes, events, workshops, and opportunities?", type: "radio", required: true, options: ["Yes", "No"] },
        { id: "final_declaration", label: "I confirm that the information provided in this application is accurate to the best of my knowledge.", type: "checkbox", required: true },
      ],
    },
  ],
};
