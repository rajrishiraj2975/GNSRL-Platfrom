import type { PermissionCode } from "@gnsrl/access-control";

export type { MembershipFormField, MembershipFormSection, MembershipFormSettings } from "../data/membershipForm";

export type AdminPhase = "loading" | "login" | "dashboard";
export type AdminSection =
  | "membershipRequests"
  | "membershipForm"
  | "members"
  | "renewals"
  | "programs"
  | "publications"
  | "insights"
  | "partners"
  | "membershipId"
  | "passwordResets"
  | "emailMessages"
  | "superAdmins"
  | "users"
  | "roles"
  | "permissions"
  | "auditLog"
  | "settings"
  | "profile"
  | "contact"
  | "contactEnquiries"
  | "social"
  | "legal";

export type ContactInterestOption = {
  id: string;
  label: string;
  is_enabled: boolean;
};

export type ContactSetting = {
  address: string;
  mobile: string;
  email: string;
  partnership_email: string;
  membership_email: string;
  response_note: string;
  interest_options: ContactInterestOption[];
  show_address: boolean;
  show_mobile: boolean;
  show_email: boolean;
};

export type ContactEnquiryStatus = "new" | "in_review" | "responded" | "archived";

export type ContactEnquiry = {
  id: number;
  full_name: string;
  mobile: string;
  email: string;
  area_of_interest: string;
  description: string;
  status: ContactEnquiryStatus;
  submitted_at: string;
  reply_text: string;
  replied_at: string;
};

export type LegalPageSetting = {
  slug: string;
  title: string;
  is_visible: boolean;
  content: string;
};

export type LegalHistoryEntry = {
  id: number;
  slug: string;
  title: string;
  is_visible: boolean;
  changed_at: string;
  changed_by_name: string;
};

export type SocialLinkSetting = {
  platform: string;
  is_visible: boolean;
  url: string;
};

export type PartnerEntry = {
  id: string;
  name: string;
  logoUrl: string;
  websiteUrl: string;
  isVisible: boolean;
  category: string;
  startDate: string;
  endDate: string;
  status: "existing" | "application" | "expired";
};

export type PublicationAuthor = { id: string; source: "member" | "external"; member_id: number | null; name: string; affiliation: string };
export type LibraryAuthorMember = { id: number; membership_id: string; full_name: string; organization: string };

export type PartnershipSettings = {
  isVisible: boolean;
  partners: PartnerEntry[];
  categories: string[];
};

export type ContentEntry = {
  id: number;
  kind: "program" | "publication" | "insight";
  slug: string;
  header: string;
  image_url: string;
  description: string;
  content: string;
  external_url: string;
  is_published: boolean;
  content_type?: "" | "interview" | "news" | "perspective" | "update";
  interview_format?: "" | "video" | "q-and-a";
  author_name?: string;
  author_role?: string;
  interviewer_name?: string;
  published_at?: string;
  duration_label?: string;
  topic?: string;
  news_origin?: "gnsrl" | "market";
  source_name?: string;
  news_source_id?: number | null;
  is_featured?: boolean;
  display_order?: number;
  workflow_status?: ContentWorkflowStatus;
  is_searchable?: boolean;
  scheduled_at?: string;
  domains?: string[];
  category_id?: number | null;
  category_name?: string;
  publication_mode?: "hosted" | "external";
  document_url?: string;
  doi?: string;
  journal_title?: string;
  volume?: string;
  issue?: string;
  page_range?: string;
  license_label?: string;
  peer_review_status?: string;
  affiliations?: string;
  publication_authors?: PublicationAuthor[];
  keywords?: string[];
  citation_text?: string;
  data_availability?: string;
  ethics_statement?: string;
  author_contributions?: string;
  funding_statement?: string;
  conflict_statement?: string;
  acknowledgements?: string;
  references_html?: string;
  preparation_status?: "uploaded" | "extracted" | "validated" | "approved" | "published";
  review_comment?: string;
  showcase_surface?: "" | "library.current" | "library.latest" | "insights.featured";
  showcase_position?: number;
};

export type ContentWorkflowStatus = "draft" | "returned" | "pending_approval" | "upcoming" | "live" | "record" | "non_searchable" | "deleted";

export type ContentDraft = Omit<ContentEntry, "id" | "slug">;

export type InsightNewsSource = {
  id: number;
  name: string;
  feed_url: string;
  website_url: string;
  category: string;
  is_active: boolean;
  fetch_interval_minutes: number;
  last_fetched_at: string;
  last_error: string;
};

export type PublicationCategory = {
  id: number;
  name: string;
  created_at: string;
  document_count: number;
};

export type RoleSetting = {
  id: number;
  name: string;
  description: string;
  is_system: boolean;
  permissions: AdminPermission[];
  approval_scopes: ApprovalScope[];
  max_assignments: number;
  assigned_count: number;
};

export type AdminPermission = PermissionCode;
export type ApprovalScope =
  | "membership"
  | "programs"
  | "publications"
  | "insights"
  | "member_profiles"
  | "partnerships"
  | "password_resets"
  | "account_changes";

export type AdminUserSetting = {
  id: number;
  username: string;
  full_name: string;
  display_name: string;
  preferred_name: string;
  mobile: string;
  secondary_email: string;
  sa_slot: "none" | "primary" | "secondary";
  force_password_change: boolean;
  primary_email_verified: boolean;
  is_super_admin: boolean;
  is_master_admin: boolean;
  membership_id: string;
  membership_end_date: string;
  membership_status: "active" | "deactivated" | "expired" | "not_linked";
  role_eligible: boolean;
  roles: RoleSetting[];
  permissions: AdminPermission[];
  approval_scopes: ApprovalScope[];
};

export type UserChangeRequest = {
  id: number;
  user_id: number;
  username: string;
  full_name: string;
  change_type: "email" | "secondary_email" | "display_name" | "password";
  proposed_value: string;
  status: "awaiting_approval" | "approved" | "rejected" | "superseded";
  requested_at: string;
  reviewed_at: string;
};

export type PasswordResetRequest = {
  id: number;
  username: string;
  status: "requested" | "awaiting_approval" | "approved" | "rejected" | "completed" | "expired";
  requested_at: string;
  reset_at: string;
  reviewed_at: string;
};

export type AdminUiSettings = {
  password_reveal_seconds: number;
  density: "compact" | "comfortable";
  notifications_enabled: boolean;
};

export type AdminNotification = {
  id: string;
  label: string;
  detail: string;
  section: AdminSection;
  count: number;
};

export type AdminNotificationSummary = {
  total: number;
  items: AdminNotification[];
};

export type AuditLogEntry = {
  id: number;
  actor_user_id: number;
  actor_name: string;
  actor_email: string;
  action: string;
  area: string;
  summary: string;
  http_method: string;
  request_path: string;
  target_id: string;
  status_code: number;
  created_at: string;
};

export type AuditLogResponse = {
  items: AuditLogEntry[];
  total: number;
  delete_locked: boolean;
  delete_locked_until: string;
};

export type MembershipIdSetting = {
  prefix: string;
  separator: string;
  digits: number;
  include_year: boolean;
  year_digits: number;
  next_number: number;
};

export type MembershipRequest = {
  id: number;
  full_name: string;
  email: string;
  region: string;
  current_role: string;
  organization: string;
  pathway: string;
  statement: string;
  status: string;
  payment_status: string;
  submitted_at: string;
  answers: { key: string; label: string; value: string }[];
  review_notes: string;
  section_reviews: Record<string, boolean>;
  is_deleted: boolean;
  deletion_reason: string;
  deleted_at: string;
  deleted_by: number;
};

export type MembershipRecord = {
  id: number;
  membership_id: string;
  full_name: string;
  email: string;
  start_date: string;
  renewed_on: string;
  end_date: string;
  tenure_months: number;
  profile_image_url: string;
  gnsrl_role: string;
  short_bio: string;
  linkedin_url: string;
  show_on_about: boolean;
  show_on_team: boolean;
  display_order: number;
  position_code: string;
  public_visibility: "about" | "team" | "none";
  profile_status: "approved" | "pending_approval";
  mobile: string;
  region: string;
  current_role: string;
  organization: string;
  pathway: string;
  research_domains: string[];
  is_active: boolean;
  deactivated_at: string;
  deactivation_reason: string;
  is_deleted: boolean;
  deleted_at: string;
  deleted_by: number;
  membership_status: "active" | "near_renewal" | "expired" | "deactivated" | "deleted";
  admin_user_id: number | null;
  admin_login_available: boolean;
  admin_login_active: boolean;
  admin_is_super_admin: boolean;
  admin_roles: string[];
};

export type MembershipRenewalRecord = {
  id: number;
  member_id: number;
  membership_id: string;
  full_name: string;
  email: string;
  status: "due_soon" | "awaiting_payment" | "ready" | "completed" | "cancelled";
  previous_end_date: string;
  renewal_start_date: string;
  renewal_end_date: string;
  tenure_months: number;
  payment_status: "pending" | "paid" | "waived";
  payment_id: number | null;
  amount_minor: number;
  currency: string;
  payment_method: string;
  payment_reference: string;
  receipt_number: string;
  paid_at: string;
  waiver_reason: string;
  notes: string;
  started_at: string;
  completed_at: string;
  cancelled_at: string;
  version: number;
};

export type SystemEmailSetting = {
  sender_name: string;
  sender_email: string;
  sender_email_locked?: boolean;
  reply_to_email: string;
  updated_at?: string;
};

export type ContactEmailRoute = "general" | "partnership" | "membership";

export type EmailTestRecipient = { id: number; full_name: string; membership_id: string; email: string; status: string };
export type EmailTestRecipientSearch = { items: EmailTestRecipient[]; limit: number };
export type EmailTestSender = { sender_name: string; sender_email: string; formatted_sender: string };
export type AdminEmailTestContext = { kind: "contact_route" | "message_template" | "system_sender"; key: string; label: string };
export type AdminEmailTestResult = { status: "accepted" | "not_configured" | "failed"; sender: string; recipient: string; request_id: string; context: AdminEmailTestContext; recipient_member: EmailTestRecipient; detail?: string };

export type MemberProfileDraft = Pick<MembershipRecord,
  | "profile_image_url"
  | "gnsrl_role"
  | "short_bio"
  | "linkedin_url"
  | "mobile"
  | "region"
  | "current_role"
  | "organization"
  | "pathway"
  | "research_domains"
>;

export type EmailMessageType = string;

export type EmailMessagePurpose = {
  id: number;
  slug: string;
  label: string;
  description: string;
  is_active: boolean;
  is_system: boolean;
  created_at: string;
  updated_at: string;
};

export type EmailMessageTemplate = {
  id: number;
  message_type: EmailMessageType;
  name: string;
  subject: string;
  content: string;
  sender_email: string;
  resolved_sender_email: string;
  delay_minutes: number;
  renewal_notice_days: 30 | 45 | 60;
  renewal_frequency_days: 1 | 3 | 5;
  is_active: boolean;
  send_automatically: boolean;
  created_at: string;
  updated_at: string;
};
