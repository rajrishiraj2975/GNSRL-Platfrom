import type { Row } from "@libsql/client/web";
import { defaultContactInterestOptions, type ContactInterestOption } from "../../app/data/contact";
import { defaultMembershipForm, standardizeMembershipFormSections, type MembershipFormSection } from "../../app/data/membershipForm";
import { booleanFromDb, numberValue, rows, stringValue } from "./database";

const stringArray = (value: Row[string]) => {
  try {
    const parsed = JSON.parse(stringValue(value));
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch { return []; }
};

export const roleView = (row: Row) => ({
  id: numberValue(row.id),
  name: stringValue(row.name),
  description: stringValue(row.description),
  is_system: booleanFromDb(row.is_system),
  permissions: stringArray(row.permissions_json),
  approval_scopes: stringArray(row.approval_scopes_json),
  max_assignments: numberValue(row.max_assignments),
  assigned_count: numberValue(row.assigned_count),
});

export const userView = async (row: Row) => {
  const rolesForUser = (await rows(
    "SELECT roles.*, (SELECT COUNT(*) FROM user_roles counted WHERE counted.role_id = roles.id) AS assigned_count FROM roles JOIN user_roles ON roles.id = user_roles.role_id WHERE user_roles.user_id = ? AND roles.is_deleted = 0 ORDER BY roles.name",
    [numberValue(row.id)],
  )).map(roleView);
  const member = (await rows("SELECT * FROM members WHERE email IN (?, ?) AND is_deleted = 0 ORDER BY end_date DESC LIMIT 1", [stringValue(row.username), stringValue(row.secondary_email)]))[0];
  const membershipEnd = stringValue(member?.end_date);
  const membershipActive = Boolean(member && booleanFromDb(member.is_active) && membershipEnd >= new Date().toISOString().slice(0, 10));
  const isSuperAdmin = booleanFromDb(row.is_super_admin);
  const isMasterAdmin = isSuperAdmin || rolesForUser.some((role) => ["Master Admin", "Admin"].includes(role.name));
  return {
    id: numberValue(row.id),
    username: stringValue(row.username),
    full_name: stringValue(row.full_name),
    display_name: stringValue(row.display_name),
    preferred_name: stringValue(row.display_name) || stringValue(row.full_name) || "Administrator",
    mobile: stringValue(row.mobile),
    secondary_email: stringValue(row.secondary_email),
    sa_slot: stringValue(row.sa_slot) || "none",
    force_password_change: booleanFromDb(row.force_password_change),
    primary_email_verified: row.primary_email_verified === undefined ? true : booleanFromDb(row.primary_email_verified),
    is_super_admin: isSuperAdmin,
    is_master_admin: isMasterAdmin,
    membership_id: stringValue(member?.membership_id),
    membership_end_date: membershipEnd,
    membership_status: membershipActive ? "active" : member && !booleanFromDb(member.is_active) ? "deactivated" : member ? "expired" : "not_linked",
    role_eligible: isSuperAdmin || membershipActive,
    roles: rolesForUser,
    permissions: [...new Set(rolesForUser.flatMap((role) => role.permissions))],
    approval_scopes: [...new Set(rolesForUser.flatMap((role) => role.approval_scopes))],
  };
};

export const contactView = (row: Row) => {
  let interestOptions: ContactInterestOption[] = defaultContactInterestOptions;
  try {
    const parsed = JSON.parse(stringValue(row.interest_options_json));
    if (Array.isArray(parsed) && parsed.length) interestOptions = parsed as ContactInterestOption[];
  } catch {
    interestOptions = defaultContactInterestOptions;
  }
  return {
    address: stringValue(row.address),
    mobile: stringValue(row.mobile),
    email: stringValue(row.email),
    partnership_email: stringValue(row.partnership_email),
    membership_email: stringValue(row.membership_email),
    response_note: stringValue(row.response_note),
    interest_options: interestOptions.map((option) => ({
      id: String(option.id ?? ""),
      label: String(option.label ?? ""),
      is_enabled: Boolean(option.is_enabled),
    })),
    show_address: booleanFromDb(row.show_address),
    show_mobile: booleanFromDb(row.show_mobile),
    show_email: booleanFromDb(row.show_email),
  };
};

export const contactEnquiryView = (row: Row) => ({
  id: numberValue(row.id),
  full_name: stringValue(row.full_name),
  mobile: stringValue(row.mobile),
  email: stringValue(row.email),
  area_of_interest: stringValue(row.area_of_interest),
  description: stringValue(row.description),
  status: stringValue(row.status),
  submitted_at: stringValue(row.submitted_at),
  reply_text: stringValue(row.reply_text),
  replied_at: stringValue(row.replied_at),
});

export const socialView = (row: Row) => ({
  platform: stringValue(row.platform),
  url: stringValue(row.url),
  is_visible: booleanFromDb(row.is_visible),
});

export const legalView = (row: Row) => ({
  slug: stringValue(row.slug),
  title: stringValue(row.title),
  content: stringValue(row.content),
  is_visible: booleanFromDb(row.is_visible),
});

const publicationAuthors = (row: Row) => {
  try {
    const parsed = JSON.parse(stringValue(row.authors_json));
    if (Array.isArray(parsed)) {
      const authors = parsed.slice(0, 50).map((value, index) => {
        const author = value && typeof value === "object" ? value as Record<string, unknown> : {};
        const memberId = Number(author.member_id);
        return {
          id: String(author.id || `author-${index + 1}`),
          source: author.source === "member" && Number.isInteger(memberId) && memberId > 0 ? "member" : "external",
          member_id: author.source === "member" && Number.isInteger(memberId) && memberId > 0 ? memberId : null,
          name: String(author.name ?? "").trim(),
          affiliation: String(author.affiliation ?? "").trim(),
        };
      }).filter((author) => author.name);
      if (authors.length) return authors;
    }
  } catch { /* Older records are projected from the legacy fields below. */ }
  const names = stringValue(row.author_name).split(/\s*;\s*|\n+/).map((value) => value.trim()).filter(Boolean);
  const affiliations = stringValue(row.affiliations).split(/\n+/).map((value) => value.trim()).filter(Boolean);
  return names.map((name, index) => ({
    id: `legacy-author-${index + 1}`,
    source: "external" as const,
    member_id: null,
    name,
    affiliation: affiliations[index]?.replace(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*:\\s*`, "i"), "") || "",
  }));
};

export const contentView = (row: Row) => ({
  id: numberValue(row.id),
  kind: stringValue(row.kind),
  slug: stringValue(row.slug),
  header: stringValue(row.header),
  image_url: stringValue(row.image_url),
  description: stringValue(row.description),
  content: stringValue(row.content),
  external_url: stringValue(row.external_url),
  content_type: stringValue(row.content_type),
  interview_format: stringValue(row.interview_format),
  author_name: stringValue(row.author_name),
  author_role: stringValue(row.author_role),
  interviewer_name: stringValue(row.interviewer_name),
  published_at: stringValue(row.published_at),
  duration_label: stringValue(row.duration_label),
  topic: stringValue(row.topic),
  news_origin: stringValue(row.news_origin) || "gnsrl",
  source_name: stringValue(row.source_name),
  news_source_id: row.news_source_id === null || row.news_source_id === undefined ? null : numberValue(row.news_source_id),
  is_featured: booleanFromDb(row.is_featured),
  display_order: numberValue(row.display_order),
  is_published: booleanFromDb(row.is_published),
  workflow_status: stringValue(row.workflow_status) || "live",
  is_searchable: row.is_searchable === undefined ? true : booleanFromDb(row.is_searchable),
  scheduled_at: stringValue(row.scheduled_at),
  domains: stringArray(row.domains_json),
  category_id: row.publication_category_id === null || row.publication_category_id === undefined
    ? null
    : numberValue(row.publication_category_id),
  category_name: stringValue(row.category_name),
  publication_mode: stringValue(row.publication_mode) || "hosted",
  document_url: stringValue(row.document_url),
  doi: stringValue(row.doi),
  journal_title: stringValue(row.journal_title),
  volume: stringValue(row.volume),
  issue: stringValue(row.issue),
  page_range: stringValue(row.page_range),
  license_label: stringValue(row.license_label),
  peer_review_status: stringValue(row.peer_review_status),
  affiliations: stringValue(row.affiliations),
  publication_authors: publicationAuthors(row),
  keywords: stringArray(row.keywords_json),
  citation_text: stringValue(row.citation_text),
  data_availability: stringValue(row.data_availability),
  ethics_statement: stringValue(row.ethics_statement),
  author_contributions: stringValue(row.author_contributions),
  funding_statement: stringValue(row.funding_statement),
  conflict_statement: stringValue(row.conflict_statement),
  acknowledgements: stringValue(row.acknowledgements),
  references_html: stringValue(row.references_html),
  preparation_status: stringValue(row.preparation_status) || "uploaded",
  review_comment: stringValue(row.review_comment),
  showcase_surface: stringValue(row.showcase_surface),
  showcase_position: numberValue(row.showcase_position),
});

export const publicationCategoryView = (row: Row) => ({
  id: numberValue(row.id),
  name: stringValue(row.name),
  created_at: stringValue(row.created_at),
  document_count: numberValue(row.document_count),
});

export const publicContentView = (row: Row) => {
  const entry = contentView(row);
  return {
    id: entry.id,
    kind: entry.kind,
    slug: entry.slug,
    header: entry.header,
    image_url: entry.image_url,
    description: entry.description,
    content: entry.content,
    external_url: entry.external_url,
    content_type: entry.content_type,
    interview_format: entry.interview_format,
    author_name: entry.author_name,
    author_role: entry.author_role,
    interviewer_name: entry.interviewer_name,
    published_at: entry.published_at,
    duration_label: entry.duration_label,
    topic: entry.topic,
    news_origin: entry.news_origin,
    source_name: entry.source_name,
    news_source_id: entry.news_source_id,
    is_featured: entry.is_featured,
    display_order: entry.display_order,
    workflow_status: entry.workflow_status,
    is_searchable: entry.is_searchable,
    scheduled_at: entry.scheduled_at,
    domains: entry.domains,
    category_id: entry.category_id,
    category_name: entry.category_name,
    publication_mode: entry.publication_mode,
    download_url: `/api/public/download/${entry.kind}/${entry.slug}.pdf`,
    doi: entry.doi,
    journal_title: entry.journal_title,
    volume: entry.volume,
    issue: entry.issue,
    page_range: entry.page_range,
    license_label: entry.license_label,
    peer_review_status: entry.peer_review_status,
    affiliations: entry.affiliations,
    publication_authors: entry.publication_authors,
    keywords: entry.keywords,
    citation_text: entry.citation_text,
    data_availability: entry.data_availability,
    ethics_statement: entry.ethics_statement,
    author_contributions: entry.author_contributions,
    funding_statement: entry.funding_statement,
    conflict_statement: entry.conflict_statement,
    acknowledgements: entry.acknowledgements,
    references_html: entry.references_html,
    preparation_status: entry.preparation_status,
  };
};

export const membershipIdView = (row: Row) => ({
  prefix: stringValue(row.prefix),
  separator: stringValue(row.separator),
  digits: numberValue(row.digits),
  include_year: booleanFromDb(row.include_year),
  year_digits: numberValue(row.year_digits),
  next_number: numberValue(row.next_number),
});

export const membershipFormView = (row?: Row) => {
  if (!row) return defaultMembershipForm;
  let sections: MembershipFormSection[] = defaultMembershipForm.sections;
  try {
    const parsed = JSON.parse(stringValue(row.sections_json));
    if (Array.isArray(parsed)) sections = parsed as MembershipFormSection[];
  } catch {
    sections = defaultMembershipForm.sections;
  }
  return {
    title: stringValue(row.title) || defaultMembershipForm.title,
    introduction: stringValue(row.introduction),
    confirmation: stringValue(row.confirmation) || defaultMembershipForm.confirmation,
    submitLabel: stringValue(row.submit_label) || defaultMembershipForm.submitLabel,
    isOpen: booleanFromDb(row.is_open),
    sections: standardizeMembershipFormSections(sections),
  };
};

export type PartnerEntryView = {
  id: string;
  name: string;
  logoUrl: string;
  websiteUrl: string;
  isVisible: boolean;
  category?: string;
  startDate?: string;
  endDate?: string;
  status?: "existing" | "application" | "expired";
};

export const partnershipSettingsView = (row?: Row, publicOnly = false) => {
  let partners: PartnerEntryView[] = [];
  if (row) {
    try {
      const parsed = JSON.parse(stringValue(row.partners_json));
      if (Array.isArray(parsed)) partners = parsed as PartnerEntryView[];
    } catch {
      partners = [];
    }
  }
  const normalized = partners.map((partner) => ({
    id: String(partner.id ?? ""),
    name: String(partner.name ?? ""),
    logoUrl: String(partner.logoUrl ?? ""),
    websiteUrl: String(partner.websiteUrl ?? ""),
    isVisible: Boolean(partner.isVisible),
    category: String(partner.category ?? ""),
    startDate: String(partner.startDate ?? ""),
    endDate: String(partner.endDate ?? ""),
    status: partner.status || "existing",
  }));
  let categories: string[] = [];
  try {
    const parsed = JSON.parse(row ? stringValue(row.categories_json) : "");
    if (Array.isArray(parsed)) categories = parsed.map(String);
  } catch { categories = []; }
  return {
    isVisible: row ? booleanFromDb(row.is_visible) : false,
    partners: publicOnly
      ? normalized.filter((partner) => partner.isVisible && partner.name && partner.logoUrl)
      : normalized,
    categories,
  };
};

export const membershipRequestView = (row: Row, answers: Row[] = []) => ({
  id: numberValue(row.id),
  full_name: stringValue(row.full_name),
  email: stringValue(row.email),
  region: stringValue(row.region),
  current_role: stringValue(row.current_role),
  organization: stringValue(row.organization),
  pathway: stringValue(row.pathway),
  statement: stringValue(row.statement),
  status: stringValue(row.status),
  payment_status: stringValue(row.payment_status),
  submitted_at: stringValue(row.submitted_at),
  answers: answers.map((answer) => ({
    key: stringValue(answer.field_key),
    label: stringValue(answer.label),
    value: stringValue(answer.value),
  })),
  review_notes: stringValue(row.review_notes),
  section_reviews: (() => { try { return JSON.parse(stringValue(row.section_reviews_json) || "{}"); } catch { return {}; } })(),
  is_deleted: booleanFromDb(row.is_deleted),
  deletion_reason: stringValue(row.deletion_reason),
  deleted_at: stringValue(row.deleted_at),
  deleted_by: numberValue(row.deleted_by),
});

const membershipStatus = (row: Row) => {
  const today = new Date().toISOString().slice(0, 10);
  const renewalBoundary = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const endDate = stringValue(row.end_date);
  if (booleanFromDb(row.is_deleted)) return "deleted" as const;
  if (endDate < today) return "expired" as const;
  if (!booleanFromDb(row.is_active)) return "deactivated" as const;
  if (endDate <= renewalBoundary) return "near_renewal" as const;
  return "active" as const;
};

export const memberView = (row: Row) => {
  const status = membershipStatus(row);
  const adminIsSuperAdmin = booleanFromDb(row.admin_is_super_admin);
  const adminRoles = stringValue(row.admin_roles_csv).split(",").map((role) => role.trim()).filter(Boolean);
  if (adminIsSuperAdmin && !adminRoles.includes("Super Admin")) adminRoles.unshift("Super Admin");
  return {
    id: numberValue(row.id), membership_id: stringValue(row.membership_id), full_name: stringValue(row.full_name),
    email: stringValue(row.email), start_date: stringValue(row.start_date), renewed_on: stringValue(row.renewed_on),
    end_date: stringValue(row.end_date), tenure_months: numberValue(row.tenure_months),
    profile_image_url: stringValue(row.profile_image_url), gnsrl_role: stringValue(row.gnsrl_role),
    short_bio: stringValue(row.short_bio), linkedin_url: stringValue(row.linkedin_url),
    show_on_about: booleanFromDb(row.show_on_about), show_on_team: booleanFromDb(row.show_on_team),
    display_order: numberValue(row.display_order), position_code: stringValue(row.position_code),
    public_visibility: booleanFromDb(row.show_on_about) ? "about" : booleanFromDb(row.show_on_team) ? "team" : "none",
    profile_status: stringValue(row.profile_status) || "approved", mobile: stringValue(row.mobile),
    region: stringValue(row.region), current_role: stringValue(row.current_role), organization: stringValue(row.organization),
    pathway: stringValue(row.pathway) || "Membership", research_domains: stringArray(row.research_domains_json),
    is_active: booleanFromDb(row.is_active), deactivated_at: stringValue(row.deactivated_at),
    deactivation_reason: stringValue(row.deactivation_reason), is_deleted: booleanFromDb(row.is_deleted),
    deleted_at: stringValue(row.deleted_at), deleted_by: numberValue(row.deleted_by), membership_status: status,
    admin_user_id: numberValue(row.admin_user_id) || null,
    admin_login_available: Boolean(numberValue(row.admin_user_id)),
    admin_login_active: booleanFromDb(row.admin_login_active) && ["active", "near_renewal"].includes(status),
    admin_is_super_admin: adminIsSuperAdmin,
    admin_roles: adminRoles,
  };
};

export const publicTeamMemberView = (row: Row) => ({
  id: numberValue(row.id),
  full_name: stringValue(row.full_name),
  profile_image_url: stringValue(row.profile_image_url),
  gnsrl_role: stringValue(row.gnsrl_role),
  short_bio: stringValue(row.short_bio),
  linkedin_url: stringValue(row.linkedin_url),
  display_order: numberValue(row.display_order),
});
