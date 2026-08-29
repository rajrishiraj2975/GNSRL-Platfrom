import { execute, firstRow, rows } from "./database";
import {
  ApiError,
  booleanValue,
  integerValue,
  optionalString,
  requiredString,
} from "./http";
import { requirePermission, type AuthorizedUser } from "./security";
import { programDomainOptions } from "../../app/data/contentTaxonomy";
import { isPermissionCode } from "@gnsrl/access-control";
import { managedQaHtml, managedRichHtml } from "@gnsrl/contracts";

const makeSlug = (header: string) => header.toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "") || "content";

export const uniqueSlug = async (header: string) => {
  const base = makeSlug(header);
  let candidate = base;
  let suffix = 2;
  while (await firstRow("SELECT id FROM content_entries WHERE slug = ?", [candidate])) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  return candidate;
};

export const validKinds = new Set(["program", "publication", "insight"]);
const validInsightTypes = new Set(["interview", "news", "perspective", "update"]);
const validInterviewFormats = new Set(["", "video", "q-and-a"]);
const validWorkflowStatuses = new Set(["draft", "returned", "pending_approval", "upcoming", "live", "record", "non_searchable", "deleted"]);
const validProgramDomains = new Set<string>(programDomainOptions);
const onScreenLimit = 8;

const publicationAuthorValues = (body: Record<string, unknown>) => {
  const supplied = Array.isArray(body.publication_authors) ? body.publication_authors : [];
  const legacyName = optionalString(body.author_name, 4000);
  const legacyAffiliation = optionalString(body.affiliations, 4000);
  const inputs = supplied.length ? supplied : legacyName
    ? legacyName.split(/\s*;\s*|\n+/).filter(Boolean).map((name, index) => ({
      id: `legacy-${index + 1}`,
      source: "external",
      member_id: null,
      name,
      affiliation: legacyAffiliation.split(/\n+/)[index] || "",
    }))
    : [];
  if (!inputs.length) throw new ApiError(422, "Add at least one Library author");
  if (inputs.length > 50) throw new ApiError(422, "A Library record can contain no more than 50 authors");
  const memberIds = new Set<number>();
  return inputs.map((value, index) => {
    const author = value && typeof value === "object" ? value as Record<string, unknown> : {};
    const source = author.source === "member" ? "member" as const : "external" as const;
    const memberId = source === "member" ? integerValue(author.member_id, `Author ${index + 1} member`, 1, Number.MAX_SAFE_INTEGER) : null;
    if (memberId && memberIds.has(memberId)) throw new ApiError(422, "The same GNSRL member cannot be added twice as an author");
    if (memberId) memberIds.add(memberId);
    return {
      id: optionalString(author.id, 100) || `${source}-${memberId || index + 1}`,
      source,
      member_id: memberId,
      name: requiredString(author.name, `Author ${index + 1} name`, 2, 180),
      affiliation: requiredString(author.affiliation, `Author ${index + 1} affiliation`, 2, 500),
    };
  });
};

export const validatePublicationAuthorMembers = async (
  kind: string,
  authors: ReturnType<typeof publicationAuthorValues>,
) => {
  if (kind !== "publication") return authors;
  const memberIds = authors.flatMap((author) => author.source === "member" && author.member_id ? [author.member_id] : []);
  if (!memberIds.length) return authors;
  const memberRows = await rows(
    `SELECT id, full_name FROM members WHERE id IN (${memberIds.map(() => "?").join(", ")})
     AND is_deleted = 0 AND is_active = 1 AND end_date >= date('now')`,
    memberIds,
  );
  const names = new Map(memberRows.map((member) => [Number(member.id), String(member.full_name ?? "").trim()]));
  if (names.size !== memberIds.length) throw new ApiError(422, "One or more selected GNSRL authors are no longer active members");
  return authors.map((author) => author.source === "member" && author.member_id
    ? { ...author, name: names.get(author.member_id) || author.name }
    : author);
};

export const contentSelect = `SELECT content_entries.*, publication_categories.name AS category_name
  FROM content_entries
  LEFT JOIN publication_categories ON publication_categories.id = content_entries.publication_category_id`;

const permissionDomainByKind: Record<string, string> = {
  program: "content.program",
  publication: "content.library",
  insight: "content.insight",
};

export const requireContentPermission = (user: AuthorizedUser, kind: string, action: string) => {
  const permission = `${permissionDomainByKind[kind]}.${action}`;
  if (!isPermissionCode(permission)) throw new ApiError(403, "This content operation is not assigned a stable permission");
  requirePermission(user, permission);
};

export const requireFunctionalAccess = (user: AuthorizedUser, kind: string) => {
  requireContentPermission(user, kind, "create_edit");
};

export const requireApprovalAuthority = (user: AuthorizedUser, kind: string) => {
  requireContentPermission(user, kind, "approve");
};

export const normalizeOnScreenOrder = async (kind: string) => {
  const liveEntries = await rows(
    `SELECT id FROM content_entries
     WHERE kind = ? AND workflow_status = 'live'
     ORDER BY CASE WHEN display_order > 0 THEN 0 ELSE 1 END,
       display_order ASC, created_at DESC, id DESC`,
    [kind],
  );
  for (const [index, entry] of liveEntries.entries()) {
    await execute("UPDATE content_entries SET display_order = ? WHERE id = ?", [index + 1, Number(entry.id)]);
  }
};

export const moveOnScreenEntry = async (kind: string, id: number, direction: -1 | 1) => {
  await normalizeOnScreenOrder(kind);
  const liveEntries = await rows(
    `SELECT id, display_order FROM content_entries
     WHERE kind = ? AND workflow_status = 'live'
     ORDER BY display_order ASC, id ASC`,
    [kind],
  );
  const currentIndex = liveEntries.findIndex((entry) => Number(entry.id) === id);
  const targetIndex = currentIndex + direction;
  if (currentIndex < 0) throw new ApiError(409, "Only OnScreen records can be reordered");
  if (targetIndex < 0 || targetIndex >= liveEntries.length) return;
  const current = liveEntries[currentIndex];
  const target = liveEntries[targetIndex];
  await execute("UPDATE content_entries SET display_order = 0 WHERE id = ?", [id]);
  await execute("UPDATE content_entries SET display_order = ? WHERE id = ?", [Number(current.display_order), Number(target.id)]);
  await execute("UPDATE content_entries SET display_order = ? WHERE id = ?", [Number(target.display_order), id]);
};

export const enforceOnScreenLimit = async (kind: string, preferredId?: number) => {
  if (kind === "insight") {
    await execute(
      `UPDATE content_entries SET workflow_status = 'non_searchable', is_published = 0, is_searchable = 0
       WHERE kind = 'insight' AND interview_format = 'video' AND TRIM(external_url) = ''
       AND workflow_status IN ('live', 'record')`,
    );
  }
  await execute(
    "UPDATE content_entries SET is_published = 1, is_searchable = 1 WHERE kind = ? AND workflow_status IN ('live', 'record')",
    [kind],
  );
  await execute(
    "UPDATE content_entries SET is_published = 0, is_searchable = 0 WHERE kind = ? AND workflow_status = 'non_searchable'",
    [kind],
  );
  const liveEntries = await rows(
    `SELECT id FROM content_entries
     WHERE kind = ? AND workflow_status = 'live'
     ORDER BY CASE WHEN id = ? THEN 0 ELSE 1 END,
       CASE WHEN display_order > 0 THEN 0 ELSE 1 END,
       display_order ASC, created_at DESC, id DESC`,
    [kind, preferredId ?? -1],
  );
  for (const entry of liveEntries.slice(onScreenLimit)) {
    await execute(
      "UPDATE content_entries SET workflow_status = 'record', is_published = 1, is_searchable = 1, display_order = 0 WHERE id = ?",
      [Number(entry.id)],
    );
  }
  await normalizeOnScreenOrder(kind);
};

export const contentValues = (body: Record<string, unknown>) => {
  const kind = optionalString(body.kind, 24);
  if (!validKinds.has(kind)) throw new ApiError(422, "Content kind is invalid");
  const header = requiredString(body.header, "Header", 2, 240);
  const rawContent = optionalString(body.content, 1_000_000);
  const content = kind === "insight" && body.content_type === "interview" && body.interview_format === "q-and-a"
    ? managedQaHtml(rawContent)
    : managedRichHtml(rawContent);
  const externalUrl = optionalString(body.external_url, 500);
  const publicationMode = kind === "publication" && body.publication_mode === "external" ? "external" : "hosted";
  const documentUrl = optionalString(body.document_url, 1000);
  if (kind === "publication" && publicationMode === "hosted" && !content && !documentUrl) {
    throw new ApiError(422, "Upload the approved DOCX manuscript or add the full scholarly content");
  }
  if (kind === "publication" && publicationMode === "external" && !externalUrl) {
    throw new ApiError(422, "Add the external DOI or source link");
  }
  const contentType = kind === "insight" ? optionalString(body.content_type, 24) : "";
  if (kind === "insight" && !validInsightTypes.has(contentType)) throw new ApiError(422, "Insight content type is invalid");
  const suppliedFormat = kind === "insight" ? optionalString(body.interview_format, 24) : "";
  if (!validInterviewFormats.has(suppliedFormat)) throw new ApiError(422, "Interview format is invalid");
  const interviewFormat = contentType === "interview" ? suppliedFormat : "";
  if (contentType === "interview" && !interviewFormat) throw new ApiError(422, "Choose video or written Q&A for an interview");
  if (contentType === "interview" && interviewFormat === "video") {
    if (!externalUrl) throw new ApiError(422, "A video interview needs a YouTube or external video link");
    try {
      const videoUrl = new URL(externalUrl);
      if (videoUrl.protocol !== "https:" && videoUrl.protocol !== "http:") throw new Error("Unsupported protocol");
    } catch {
      throw new ApiError(422, "Enter a valid YouTube or external video link");
    }
  }
  const newsOrigin = kind === "insight" && contentType === "news" && body.news_origin === "market" ? "market" : "gnsrl";
  const sourceName = newsOrigin === "market" ? requiredString(body.source_name, "Source name", 2, 180) : optionalString(body.source_name, 180);
  const newsSourceId = newsOrigin === "market" && Number(body.news_source_id) > 0 ? Number(body.news_source_id) : null;
  if (newsOrigin === "market") {
    if (!externalUrl) throw new ApiError(422, "Market news needs the original article URL");
    try {
      const sourceUrl = new URL(externalUrl);
      if (!["https:", "http:"].includes(sourceUrl.protocol)) throw new Error("Unsupported protocol");
    } catch {
      throw new ApiError(422, "Enter a valid original market-news URL");
    }
  }
  const publishedAt = kind === "insight" || kind === "publication" ? optionalString(body.published_at, 10) : "";
  if (publishedAt && !/^\d{4}-\d{2}-\d{2}$/.test(publishedAt)) throw new ApiError(422, "Publication date is invalid");
  const workflowStatus = optionalString(body.workflow_status, 24) || "live";
  if (!validWorkflowStatuses.has(workflowStatus)) throw new ApiError(422, "Workflow status is invalid");
  const domains = kind === "program" && Array.isArray(body.domains)
    ? [...new Set(body.domains.map((domain) => optionalString(domain, 120)).filter(Boolean))]
    : [];
  if (kind === "program" && !domains.length) throw new ApiError(422, "Select at least one program domain");
  if (domains.some((domain) => !validProgramDomains.has(domain))) throw new ApiError(422, "One or more program domains are invalid");
  const categoryId = kind === "publication" ? Number(body.category_id ?? 0) : null;
  if (kind === "publication" && (!Number.isInteger(categoryId) || Number(categoryId) < 1)) {
    throw new ApiError(422, "Select a publication category");
  }
  const keywords = kind === "publication" && Array.isArray(body.keywords)
    ? body.keywords.map((keyword) => optionalString(keyword, 80)).filter(Boolean).slice(0, 20)
    : [];
  const authors = kind === "publication" ? publicationAuthorValues(body) : [];
  const authorName = authors.map((author) => author.name).join("; ");
  const affiliations = authors.map((author) => `${author.name}: ${author.affiliation}`).join("\n");
  const preparationStatus = kind === "publication" ? "published" : "";
  return {
    kind, header, content, externalUrl, publicationMode, documentUrl, contentType, interviewFormat,
    publishedAt, workflowStatus, domains, categoryId, keywords, preparationStatus, newsOrigin, sourceName, newsSourceId,
    imageUrl: optionalString(body.image_url, 500),
    description: managedRichHtml(optionalString(body.description, 20_000)),
    isPublished: workflowStatus === "live" || workflowStatus === "record" ? true : workflowStatus === "non_searchable" ? false : booleanValue(body.is_published, false),
    authorName: kind === "insight" ? optionalString(body.author_name, 180) : authorName,
    authorRole: kind === "insight" ? optionalString(body.author_role, 180) : "",
    interviewerName: kind === "insight" && contentType === "interview" ? requiredString(body.interviewer_name, "Interviewed by", 2, 180) : "",
    durationLabel: kind === "insight" ? optionalString(body.duration_label, 80) : "",
    topic: kind === "insight" ? optionalString(body.topic, 120) : "",
    isFeatured: kind === "insight" && booleanValue(body.is_featured),
    displayOrder: kind === "insight" ? integerValue(body.display_order, "Display order", 0, 10_000, 0) : 0,
    isSearchable: workflowStatus === "live" || workflowStatus === "record" ? true : workflowStatus === "non_searchable" ? false : booleanValue(body.is_searchable, false),
    scheduledAt: optionalString(body.scheduled_at, 16),
    doi: kind === "publication" ? optionalString(body.doi, 160) : "",
    journalTitle: kind === "publication" ? optionalString(body.journal_title, 240) : "",
    volume: kind === "publication" ? optionalString(body.volume, 40) : "",
    issue: kind === "publication" ? optionalString(body.issue, 40) : "",
    pageRange: kind === "publication" ? optionalString(body.page_range, 60) : "",
    licenseLabel: kind === "publication" ? optionalString(body.license_label, 160) : "",
    peerReviewStatus: kind === "publication" ? optionalString(body.peer_review_status, 160) : "",
    affiliations,
    authors,
    citationText: kind === "publication" ? optionalString(body.citation_text, 5000) : "",
    dataAvailability: kind === "publication" ? optionalString(body.data_availability, 10000) : "",
    ethicsStatement: kind === "publication" ? optionalString(body.ethics_statement, 10000) : "",
    authorContributions: kind === "publication" ? optionalString(body.author_contributions, 10000) : "",
    fundingStatement: kind === "publication" ? optionalString(body.funding_statement, 10000) : "",
    conflictStatement: kind === "publication" ? optionalString(body.conflict_statement, 10000) : "",
    acknowledgements: kind === "publication" ? optionalString(body.acknowledgements, 10000) : "",
    referencesHtml: kind === "publication" ? managedRichHtml(optionalString(body.references_html, 100000)) : "",
  };
};

export const validateCategory = async (kind: string, categoryId: number | null) => {
  if (kind !== "publication") return;
  const category = await firstRow("SELECT id FROM publication_categories WHERE id = ?", [categoryId ?? 0]);
  if (!category) throw new ApiError(422, "The selected publication category is no longer available");
};
