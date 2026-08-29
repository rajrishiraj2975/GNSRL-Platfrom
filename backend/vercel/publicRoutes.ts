import { execute, executeBatch, firstRow, rows } from "./database";
import { siteFirstRow, siteRows } from "./siteDatabase";
import {
  ApiError,
  emailValue,
  json,
  optionalString,
  readJson,
  requiredString,
} from "./http";
import {
  contactView,
  legalView,
  membershipFormView,
  membershipRequestView,
  partnershipSettingsView,
  publicationCategoryView,
  publicContentView,
  publicTeamMemberView,
  socialView,
} from "./serializers";
import { surfaceBySection } from "./contentPlacementStore";
import {
  COMPLETE_SEARCH_INITIAL_LIMIT,
  FEATURED_INSIGHT_SHOWCASE_LIMIT,
  LIBRARY_SHOWCASE_VISIBLE_LIMIT,
} from "../modules/content/contentPlacement";
import { createManagedContentPdf } from "./managedContentPdf";
import { outboxInsertStatement } from "./transactionalEvents";

const contactAttempts = new Map<string, number[]>();

const freshJson = (data: unknown) => Response.json(data, {
  headers: {
    "Cache-Control": "no-store, max-age=0",
    "CDN-Cache-Control": "no-store",
    "Vercel-CDN-Cache-Control": "no-store",
  },
});

const enforceContactRateLimit = (request: Request) => {
  const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const recent = (contactAttempts.get(address) ?? []).filter((attempt) => now - attempt < 15 * 60 * 1000);
  if (recent.length >= 5) throw new ApiError(429, "Please wait before sending another enquiry");
  recent.push(now);
  contactAttempts.set(address, recent);
};

export const handlePublicRoutes = async (request: Request, path: string) => {
  if (request.method === "GET" && path === "public/team-members") {
    const url = new URL(request.url);
    const placement = url.searchParams.get("placement") === "about" ? "about" : "team";
    const maximum = placement === "about" ? 8 : 1000;
    const limit = Math.min(maximum, Math.max(1, Number(url.searchParams.get("limit") ?? maximum)));
    const visibilityCondition = placement === "about" ? "show_on_about = 1" : "show_on_team = 1";
    const orderExpression = placement === "about"
      ? "display_order ASC, full_name ASC"
      : "CASE WHEN show_on_about = 1 THEN 0 ELSE 1 END ASC, display_order ASC, full_name ASC";
    const members = await rows(
      `SELECT * FROM members
       WHERE ${visibilityCondition}
         AND is_deleted = 0
         AND is_active = 1
         AND end_date >= date('now')
       ORDER BY ${orderExpression}
       LIMIT ?`,
      [limit],
    );
    return Response.json(members.map(publicTeamMemberView), {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  }

  if (request.method === "GET" && path === "public/partnerships") {
    const publicSettings = partnershipSettingsView(await firstRow("SELECT * FROM partnership_settings WHERE id = 1"), true);
    return freshJson({ isVisible: publicSettings.isVisible, partners: publicSettings.partners });
  }

  if (request.method === "GET" && path === "public/publication-categories") {
    const categories = await rows(
      `SELECT publication_categories.*, COUNT(content_entries.id) AS document_count
       FROM publication_categories
       LEFT JOIN content_entries
         ON content_entries.publication_category_id = publication_categories.id
        AND content_entries.kind = 'publication'
        AND content_entries.is_published = 1
       AND content_entries.workflow_status IN ('live', 'record')
       GROUP BY publication_categories.id
       HAVING COUNT(content_entries.id) > 0
       ORDER BY publication_categories.name`,
    );
    return freshJson(categories.map(publicationCategoryView));
  }

  if (request.method === "GET" && path === "public/membership-form") {
    return freshJson(membershipFormView(await siteFirstRow("SELECT * FROM membership_form_settings WHERE id = 1")));
  }

  if (request.method === "GET" && path === "public/settings") {
    const contact = await siteFirstRow("SELECT * FROM contact_settings WHERE id = 1");
    const legal = await siteRows("SELECT * FROM legal_pages WHERE is_visible = 1 ORDER BY slug");
    const social = await siteRows("SELECT * FROM social_links WHERE is_visible = 1 ORDER BY platform");
    return freshJson(
      {
        contact: contact ? contactView(contact) : {},
        legal: legal.map(legalView),
        social: social.map(socialView),
      },
    );
  }

  if (request.method === "POST" && path === "public/contact-enquiries") {
    const body = await readJson(request);
    if (optionalString(body.website, 300)) {
      return json({ id: 0, status: "received", message: "Your enquiry has been received" }, 201);
    }
    enforceContactRateLimit(request);
    const contactRow = await siteFirstRow("SELECT * FROM contact_settings WHERE id = 1");
    if (!contactRow) throw new ApiError(503, "Contact settings are unavailable");
    const contact = contactView(contactRow);
    const areaOfInterest = requiredString(body.area_of_interest, "Area of interest", 2, 160);
    const allowedAreas = new Set(
      contact.interest_options
        .filter((option) => option.is_enabled)
        .map((option) => option.label),
    );
    if (!allowedAreas.has(areaOfInterest)) throw new ApiError(422, "Area of interest is invalid");
    const values = {
      fullName: requiredString(body.full_name, "Name", 2, 180),
      mobile: requiredString(body.mobile, "Mobile number", 6, 80),
      email: emailValue(body.email),
      areaOfInterest,
      description: requiredString(body.description, "Description", 10, 5000),
    };
    const [created] = await executeBatch([
      {
        sql: `INSERT INTO contact_enquiries(
          full_name, mobile, email, area_of_interest, description
        ) VALUES (?, ?, ?, ?, ?) RETURNING id`,
        args: [values.fullName, values.mobile, values.email, values.areaOfInterest, values.description],
      },
      outboxInsertStatement({
        eventType: "email.workflow",
        aggregateType: "contact_enquiry",
        aggregateId: values.email,
        payload: {
          messageType: "general",
          recipient: values.email,
          values: {
            full_name: values.fullName,
            email: values.email,
            mobile: values.mobile,
            area_of_interest: values.areaOfInterest,
            description: values.description,
          },
        },
      }),
    ]);
    return json({
      id: Number(created.rows[0]?.id ?? created.lastInsertRowid),
      status: "received",
      message: "Your enquiry has reached GNSRL",
    }, 201);
  }

  const legalMatch = path.match(/^public\/legal\/([^/]+)$/);
  if (request.method === "GET" && legalMatch) {
    const page = await siteFirstRow("SELECT * FROM legal_pages WHERE slug = ? AND is_visible = 1", [legalMatch[1]]);
    if (!page) throw new ApiError(404, "Legal page not found");
    return freshJson(legalView(page));
  }

  if (request.method === "GET" && path === "public/content-showcase") {
    const kind = new URL(request.url).searchParams.get("kind");
    if (kind !== "publication" && kind !== "insight") throw new ApiError(422, "Showcase kind is invalid");
    const allRows = await rows(
      `SELECT content_entries.*, publication_categories.name AS category_name,
        content_placements.surface AS showcase_surface, content_placements.position AS showcase_position
       FROM content_entries
       LEFT JOIN publication_categories ON publication_categories.id = content_entries.publication_category_id
       LEFT JOIN content_placements ON content_placements.content_id = content_entries.id
       WHERE content_entries.kind = ? AND content_entries.is_published = 1
         AND content_entries.is_searchable = 1 AND content_entries.workflow_status IN ('live', 'record')
       ORDER BY content_entries.published_at DESC, content_entries.created_at DESC, content_entries.id DESC`,
      [kind],
    );
    const placed = (section: keyof typeof surfaceBySection, limit: number) => {
      const surface = surfaceBySection[section];
      const matches = allRows.filter((item) => String(item.showcase_surface ?? "") === surface)
        .sort((left, right) => Number(left.showcase_position) - Number(right.showcase_position));
      return { items: matches.slice(0, limit).map(publicContentView), total: matches.length, has_more: matches.length > limit };
    };
    if (kind === "publication") {
      const current = placed("current_research", LIBRARY_SHOWCASE_VISIBLE_LIMIT);
      const latest = placed("latest_research", LIBRARY_SHOWCASE_VISIBLE_LIMIT);
      return freshJson({
        current_research: current,
        latest_research: latest,
      });
    }
    const featured = placed("featured", FEATURED_INSIGHT_SHOWCASE_LIMIT);
    const fallback = allRows.filter((item) => !item.showcase_surface);
    const fallbackFeatured = fallback.filter((item) => Boolean(Number(item.is_featured))).slice(0, 2);
    return freshJson({
      featured: featured.total ? featured : { items: (fallbackFeatured.length ? fallbackFeatured : fallback.slice(0, 2)).map(publicContentView), total: fallbackFeatured.length || Math.min(2, fallback.length), has_more: false },
      gnsrl_news: { items: allRows.filter((item) => ["news", "update"].includes(String(item.content_type)) && String(item.news_origin || "gnsrl") === "gnsrl").slice(0, 4).map(publicContentView) },
      market_news: { items: allRows.filter((item) => String(item.content_type) === "news" && String(item.news_origin) === "market").slice(0, 4).map(publicContentView) },
    });
  }

  if (request.method === "GET" && path === "public/content") {
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind");
    if (kind !== "program" && kind !== "publication" && kind !== "insight") throw new ApiError(422, "Content kind is invalid");
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? 8)));
    const search = (url.searchParams.get("search") ?? "").trim();
    const domain = kind === "program" ? (url.searchParams.get("domain") ?? "").trim() : "";
    const category = kind === "publication" ? (url.searchParams.get("category") ?? "").trim() : "";
    const showcase = (url.searchParams.get("showcase") ?? "").trim();
    const searchListOnly = url.searchParams.get("search_list") === "true";
    const sort = url.searchParams.get("sort") === "oldest" ? "oldest" : "newest";
    const requestAll = url.searchParams.get("all") === "true";
    if (searchListOnly && kind !== "publication") throw new ApiError(422, "Search List is available only for Library records");
    const showcaseSurface = Object.entries(surfaceBySection).find(([section]) => section === showcase)?.[1] ?? "";
    if (showcase && !showcaseSurface) throw new ApiError(422, "Showcase filter is invalid");
    const archiveQuery = Boolean(search || domain || category || showcaseSurface || requestAll);
    const effectiveLimit = searchListOnly
      ? Math.min(limit, COMPLETE_SEARCH_INITIAL_LIMIT)
      : archiveQuery ? limit : Math.min(limit, COMPLETE_SEARCH_INITIAL_LIMIT);
    const ordering = searchListOnly
      ? "content_entries.published_at DESC, content_entries.created_at DESC, content_entries.id DESC"
      : !archiveQuery
      ? "CASE WHEN content_entries.display_order > 0 THEN 0 ELSE 1 END ASC, content_entries.display_order ASC, content_entries.created_at DESC, content_entries.id DESC"
      : kind === "insight"
        ? `content_entries.published_at ${sort === "oldest" ? "ASC" : "DESC"}, content_entries.created_at DESC, content_entries.id DESC`
        : `content_entries.created_at ${sort === "oldest" ? "ASC" : "DESC"}, content_entries.id ${sort === "oldest" ? "ASC" : "DESC"}`;
    const validVideo = "(content_entries.kind != 'insight' OR content_entries.interview_format != 'video' OR TRIM(content_entries.external_url) != '')";
    const searchFilter = kind === "program"
      ? "(content_entries.header LIKE ? OR content_entries.domains_json LIKE ?)"
      : kind === "publication"
        ? "(content_entries.header LIKE ? OR publication_categories.name LIKE ?)"
        : "(content_entries.header LIKE ? OR content_entries.description LIKE ? OR content_entries.topic LIKE ? OR content_entries.author_name LIKE ? OR content_entries.source_name LIKE ?)";
    const conditions = [
      "content_entries.kind = ?",
      "content_entries.is_published = 1",
      archiveQuery
        ? "content_entries.workflow_status IN ('live', 'record')"
        : "content_entries.workflow_status = 'live'",
      validVideo,
    ];
    const argumentsList: Array<string | number> = [kind];
    if (searchListOnly) {
      conditions.push(`NOT EXISTS (
        SELECT 1 FROM content_placements
        WHERE content_placements.content_id = content_entries.id
          AND content_placements.surface IN ('library.current', 'library.latest')
      )`);
    }
    if (search) {
      conditions.push(searchFilter);
      argumentsList.push(...(kind === "insight"
        ? [`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`]
        : [`%${search}%`, `%${search}%`]));
    }
    if (domain) {
      conditions.push("content_entries.domains_json LIKE ?");
      argumentsList.push(`%${domain}%`);
    }
    if (category) {
      conditions.push("publication_categories.name = ?");
      argumentsList.push(category);
    }
    if (showcaseSurface) {
      conditions.push("EXISTS (SELECT 1 FROM content_placements WHERE content_placements.content_id = content_entries.id AND content_placements.surface = ?)");
      argumentsList.push(showcaseSurface);
    }
    const entries = await rows(
      `SELECT content_entries.*, publication_categories.name AS category_name
       FROM content_entries
       LEFT JOIN publication_categories ON publication_categories.id = content_entries.publication_category_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY ${ordering} LIMIT ?`,
      [...argumentsList, effectiveLimit],
    );
    return freshJson(entries.map(publicContentView));
  }

  const contentMatch = path.match(/^public\/content\/([^/]+)$/);
  if (request.method === "GET" && contentMatch) {
    const entry = await firstRow(
      `SELECT content_entries.*, publication_categories.name AS category_name
       FROM content_entries
       LEFT JOIN publication_categories ON publication_categories.id = content_entries.publication_category_id
       WHERE content_entries.slug = ? AND content_entries.is_published = 1
       AND content_entries.workflow_status IN ('live', 'record')
       AND (content_entries.kind != 'insight' OR content_entries.interview_format != 'video' OR TRIM(content_entries.external_url) != '')`,
      [contentMatch[1]],
    );
    if (!entry) throw new ApiError(404, "Content not found");
    return freshJson(publicContentView(entry));
  }

  const downloadMatch = path.match(/^public\/download\/(program|publication|insight)\/([^/]+)\.pdf$/);
  if (request.method === "GET" && downloadMatch) {
    const kind = downloadMatch[1];
    const slug = decodeURIComponent(downloadMatch[2]);
    const entry = await firstRow(
      `SELECT content_entries.*, publication_categories.name AS category_name
       FROM content_entries
       LEFT JOIN publication_categories ON publication_categories.id = content_entries.publication_category_id
       WHERE content_entries.kind = ? AND content_entries.slug = ?
         AND content_entries.is_published = 1
         AND content_entries.workflow_status IN ('live', 'record')
         AND (content_entries.kind != 'insight' OR content_entries.interview_format != 'video' OR TRIM(content_entries.external_url) != '')`,
      [kind, slug],
    );
    if (!entry) throw new ApiError(404, "Published content download not found");
    const pdf = await createManagedContentPdf(publicContentView(entry), new URL(request.url).origin);
    const fileName = `${slug.replace(/[^a-z0-9-]+/gi, "-").replace(/^-+|-+$/g, "") || "gnsrl-content"}.pdf`;
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Content-Length": String(pdf.length),
        "Cache-Control": "private, no-store, max-age=0",
        "Content-Security-Policy": "sandbox",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (request.method === "POST" && path === "public/membership-requests") {
    const body = await readJson(request);
    const form = membershipFormView(await siteFirstRow("SELECT * FROM membership_form_settings WHERE id = 1"));
    if (!form.isOpen) throw new ApiError(403, "Membership applications are currently closed");
    const suppliedAnswers = body.answers && typeof body.answers === "object" && !Array.isArray(body.answers)
      ? body.answers as Record<string, unknown>
      : body;
    const fields = form.sections.flatMap((section) => section.fields);
    const normalizedAnswers = fields.map((field) => {
      const supplied = suppliedAnswers[field.id];
      const value = field.type === "checkbox"
        ? supplied === true || supplied === "true" || supplied === "Accepted" || supplied === "on" ? "Accepted" : ""
        : field.type === "multiselect"
          ? (Array.isArray(supplied) ? supplied : supplied ? [supplied] : []).map((item) => optionalString(item, 120)).filter(Boolean).join(" | ")
          : optionalString(supplied, field.type === "textarea" ? 5000 : 500);
      if (field.required && !value) throw new ApiError(422, `${field.label} is required`);
      if (["select", "radio"].includes(field.type) && value && field.options?.length && !field.options.includes(value)) {
        throw new ApiError(422, `${field.label} is invalid`);
      }
      if (field.type === "multiselect" && value && field.options?.length && value.split(" | ").some((item) => !field.options?.includes(item))) {
        throw new ApiError(422, `${field.label} contains an invalid option`);
      }
      return { key: field.id, label: field.label, value };
    });
    const answer = (key: string) => normalizedAnswers.find((item) => item.key === key)?.value ?? "";
    const derivedFullName = answer("full_name") || [answer("first_name"), answer("middle_name"), answer("last_name")].filter(Boolean).join(" ");
    const values = {
      fullName: requiredString(derivedFullName, "Full name", 2, 180),
      email: emailValue(answer("email")),
      region: optionalString(answer("region") || answer("country"), 160),
      currentRole: optionalString(answer("current_role") || answer("current_professional_status"), 160),
      organization: optionalString(answer("organization"), 200),
      pathway: optionalString(answer("pathway") || answer("membership_type"), 120) || "Membership",
      statement: optionalString(answer("statement") || answer("why_join"), 5000),
    };
    const result = await execute(
      `INSERT INTO membership_requests(
        full_name, email, region, current_role, organization, pathway, statement
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [values.fullName, values.email, values.region, values.currentRole, values.organization, values.pathway, values.statement],
    );
    const requestId = Number(result.lastInsertRowid);
    for (const item of normalizedAnswers) {
      await execute(
        "INSERT INTO membership_request_answers(request_id, field_key, label, value) VALUES (?, ?, ?, ?)",
        [requestId, item.key, item.label, item.value],
      );
    }
    const saved = await firstRow("SELECT * FROM membership_requests WHERE id = ?", [requestId]);
    const savedAnswers = await rows("SELECT * FROM membership_request_answers WHERE request_id = ? ORDER BY id", [requestId]);
    return json(membershipRequestView(saved!, savedAnswers), 201);
  }

  return undefined;
};
