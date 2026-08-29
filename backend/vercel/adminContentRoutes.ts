import { execute, firstRow, rows } from "./database";
import { ApiError, json, optionalString, readJson, requiredString } from "./http";
import { authorize, authorizeAnyPermission, authorizePermission } from "./security";
import { contentView, publicationCategoryView } from "./serializers";
import { handleAdminContentUploadRoutes } from "./adminContentUploadRoutes";
import {
  contentSelect,
  contentValues,
  enforceOnScreenLimit,
  moveOnScreenEntry,
  normalizeOnScreenOrder,
  requireApprovalAuthority,
  requireContentPermission,
  requireFunctionalAccess,
  uniqueSlug,
  validKinds,
  validateCategory,
  validatePublicationAuthorMembers,
} from "./adminContentRouteSupport";

export const handleAdminContentRoutes = async (request: Request, path: string) => {
  if (request.method === "GET" && path === "admin/library-author-members") {
    await authorizePermission(request, "content.library.create_edit");
    const parameters = new URL(request.url).searchParams;
    const query = optionalString(parameters.get("q"), 120);
    const requestedLimit = Number(parameters.get("limit") || 20);
    const limit = Number.isInteger(requestedLimit) ? Math.min(50, Math.max(1, requestedLimit)) : 20;
    const pattern = `%${query}%`;
    const members = await rows(
      `SELECT id, membership_id, full_name, organization FROM members
       WHERE is_deleted = 0 AND is_active = 1 AND end_date >= date('now')
         AND (? = '' OR full_name LIKE ? OR membership_id LIKE ? OR organization LIKE ?)
       ORDER BY full_name COLLATE NOCASE, id LIMIT ?`,
      [query, pattern, pattern, pattern, limit],
    );
    return json({
      items: members.map((member) => ({
        id: Number(member.id),
        membership_id: String(member.membership_id ?? ""),
        full_name: String(member.full_name ?? ""),
        organization: String(member.organization ?? ""),
      })),
    });
  }

  if (request.method === "GET" && path === "admin/publication-categories") {
    await authorizePermission(request, "content.library.view");
    const categories = await rows(
      `SELECT publication_categories.id, publication_categories.name, publication_categories.created_at,
        COUNT(content_entries.id) AS document_count
       FROM publication_categories
       LEFT JOIN content_entries ON content_entries.publication_category_id = publication_categories.id
         AND content_entries.kind = 'publication'
       GROUP BY publication_categories.id, publication_categories.name, publication_categories.created_at
       ORDER BY publication_categories.name COLLATE NOCASE`,
    );
    return json(categories.map(publicationCategoryView));
  }

  if (request.method === "POST" && path === "admin/publication-categories") {
    await authorizePermission(request, "content.library.create_edit");
    const body = await readJson(request);
    const name = requiredString(body.name, "Category name", 2, 100);
    try {
      const result = await execute("INSERT INTO publication_categories(name) VALUES (?)", [name]);
      const category = await firstRow(
        "SELECT id, name, created_at, 0 AS document_count FROM publication_categories WHERE id = ?",
        [Number(result.lastInsertRowid)],
      );
      return json(publicationCategoryView(category!), 201);
    } catch (error) {
      if (String(error).toLowerCase().includes("unique")) {
        throw new ApiError(409, "A publication category with this name already exists");
      }
      throw error;
    }
  }

  const categoryDeleteMatch = path.match(/^admin\/publication-categories\/(\d+)$/);
  if (request.method === "DELETE" && categoryDeleteMatch) {
    await authorizePermission(request, "content.library.delete_restore");
    const id = Number(categoryDeleteMatch[1]);
    const category = await firstRow(
      `SELECT publication_categories.id, publication_categories.name, publication_categories.created_at,
        COUNT(content_entries.id) AS document_count
       FROM publication_categories
       LEFT JOIN content_entries ON content_entries.publication_category_id = publication_categories.id
         AND content_entries.kind = 'publication'
       WHERE publication_categories.id = ?
       GROUP BY publication_categories.id, publication_categories.name, publication_categories.created_at`,
      [id],
    );
    if (!category) throw new ApiError(404, "Publication category not found");
    const documentCount = Number(category.document_count ?? 0);
    if (documentCount > 0) {
      throw new ApiError(409, `This category contains ${documentCount} publication${documentCount === 1 ? "" : "s"}. Move or remove them before deleting the category.`);
    }
    if (new URL(request.url).searchParams.get("confirm") !== "true") {
      throw new ApiError(409, "This category contains zero documents. Confirm deletion to continue.");
    }
    await execute("DELETE FROM publication_categories WHERE id = ?", [id]);
    return json({ status: "deleted", id });
  }

  if (request.method === "GET" && path === "admin/content") {
    const kind = new URL(request.url).searchParams.get("kind");
    let allowedKinds: string[] | undefined;
    if (kind && !validKinds.has(kind)) throw new ApiError(422, "Content kind is invalid");
    if (kind) {
      await authorizePermission(request, kind === "program"
        ? "content.program.view"
        : kind === "publication" ? "content.library.view" : "content.insight.view");
    } else {
      const user = await authorizeAnyPermission(request, ["content.program.view", "content.library.view", "content.insight.view"]);
      if (!user.is_super_admin) {
        allowedKinds = [
          user.permissions.includes("content.program.view") ? "program" : "",
          user.permissions.includes("content.library.view") ? "publication" : "",
          user.permissions.includes("content.insight.view") ? "insight" : "",
        ].filter(Boolean);
      }
    }
    if (kind) await enforceOnScreenLimit(kind);
    const placementSelect = contentSelect.replace(
      "FROM content_entries",
      "FROM content_entries LEFT JOIN content_placements ON content_placements.content_id = content_entries.id",
    ).replace(
      "SELECT content_entries.*",
      "SELECT content_entries.*, content_placements.surface AS showcase_surface, content_placements.position AS showcase_position",
    );
    const entries = kind
      ? await rows(`${placementSelect} WHERE content_entries.kind = ? ORDER BY content_entries.created_at DESC`, [kind])
      : allowedKinds
        ? await rows(
          `${placementSelect} WHERE content_entries.kind IN (${allowedKinds.map(() => "?").join(", ")}) ORDER BY content_entries.created_at DESC`,
          allowedKinds,
        )
        : await rows(`${placementSelect} ORDER BY content_entries.created_at DESC`);
    return json(entries.map(contentView));
  }

  if (request.method === "POST" && path === "admin/content") {
    const user = await authorize(request);
    const values = contentValues(await readJson(request));
    requireFunctionalAccess(user, values.kind);
    values.workflowStatus = "pending_approval";
    values.isPublished = false;
    values.isSearchable = false;
    values.authors = await validatePublicationAuthorMembers(values.kind, values.authors);
    values.authorName = values.authors.map((author) => author.name).join("; ");
    values.affiliations = values.authors.map((author) => `${author.name}: ${author.affiliation}`).join("\n");
    await validateCategory(values.kind, values.categoryId);
    const result = await execute(
      `INSERT INTO content_entries(
        kind, slug, header, image_url, description, content, external_url, is_published,
        workflow_status, is_searchable, scheduled_at, content_type, interview_format, author_name, author_role, interviewer_name, published_at,
        duration_label, topic, news_origin, source_name, news_source_id, is_featured, display_order, domains_json, publication_category_id,
        publication_mode, document_url, doi, journal_title, volume, issue, page_range, license_label,
        peer_review_status, affiliations, authors_json, keywords_json, citation_text, data_availability, ethics_statement,
        author_contributions, funding_statement, conflict_statement, acknowledgements, references_html, preparation_status
        , review_comment
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        values.kind,
        await uniqueSlug(values.header),
        values.header,
        values.imageUrl,
        values.description,
        values.content,
        values.externalUrl,
        values.isPublished,
        values.workflowStatus,
        values.isSearchable,
        values.scheduledAt,
        values.contentType,
        values.interviewFormat,
        values.authorName,
        values.authorRole,
        values.interviewerName,
        values.publishedAt,
        values.durationLabel,
        values.topic,
        values.newsOrigin,
        values.sourceName,
        values.newsSourceId,
        values.isFeatured,
        values.displayOrder,
        JSON.stringify(values.domains),
        values.categoryId,
        values.publicationMode, values.documentUrl, values.doi, values.journalTitle, values.volume, values.issue,
        values.pageRange, values.licenseLabel, values.peerReviewStatus, values.affiliations, JSON.stringify(values.authors),
        JSON.stringify(values.keywords), values.citationText, values.dataAvailability, values.ethicsStatement,
        values.authorContributions, values.fundingStatement, values.conflictStatement, values.acknowledgements,
        values.referencesHtml, values.preparationStatus, "",
      ],
    );
    const entryId = Number(result.lastInsertRowid);
    if (values.workflowStatus === "live") await enforceOnScreenLimit(values.kind, entryId);
    const entry = await firstRow(`${contentSelect} WHERE content_entries.id = ?`, [entryId]);
    return json(contentView(entry!), 201);
  }

  const updateMatch = path.match(/^admin\/content\/(\d+)$/);
  if (request.method === "DELETE" && updateMatch) {
    const user = await authorize(request);
    const id = Number(updateMatch[1]);
    const existing = await firstRow("SELECT id, kind FROM content_entries WHERE id = ?", [id]);
    if (!existing) throw new ApiError(404, "Content entry not found");
    requireContentPermission(user, String(existing.kind), "delete_restore");
    await execute(
      "UPDATE content_entries SET workflow_status = 'deleted', is_published = 0, is_searchable = 0 WHERE id = ?",
      [id],
    );
    await execute("DELETE FROM content_placements WHERE content_id = ?", [id]);
    return json({ status: "deleted", id });
  }

  if (request.method === "PUT" && updateMatch) {
    const user = await authorize(request);
    const id = Number(updateMatch[1]);
    const existing = await firstRow("SELECT id FROM content_entries WHERE id = ?", [id]);
    if (!existing) throw new ApiError(404, "Content entry not found");
    const values = contentValues(await readJson(request));
    requireFunctionalAccess(user, values.kind);
    values.workflowStatus = "pending_approval";
    values.isPublished = false;
    values.isSearchable = false;
    values.authors = await validatePublicationAuthorMembers(values.kind, values.authors);
    values.authorName = values.authors.map((author) => author.name).join("; ");
    values.affiliations = values.authors.map((author) => `${author.name}: ${author.affiliation}`).join("\n");
    await validateCategory(values.kind, values.categoryId);
    await execute(
      `UPDATE content_entries SET
        kind = ?, header = ?, image_url = ?, description = ?, content = ?, external_url = ?,
        is_published = ?, content_type = ?, interview_format = ?, author_name = ?, author_role = ?, interviewer_name = ?,
        workflow_status = ?, is_searchable = ?, scheduled_at = ?, published_at = ?, duration_label = ?, topic = ?, news_origin = ?, source_name = ?, news_source_id = ?, is_featured = ?, display_order = ?,
        domains_json = ?, publication_category_id = ?, publication_mode = ?, document_url = ?, doi = ?,
        journal_title = ?, volume = ?, issue = ?, page_range = ?, license_label = ?, peer_review_status = ?,
        affiliations = ?, authors_json = ?, keywords_json = ?, citation_text = ?, data_availability = ?, ethics_statement = ?,
        author_contributions = ?, funding_statement = ?, conflict_statement = ?, acknowledgements = ?,
        references_html = ?, preparation_status = ?, review_comment = ''
      WHERE id = ?`,
      [
        values.kind,
        values.header,
        values.imageUrl,
        values.description,
        values.content,
        values.externalUrl,
        values.isPublished,
        values.contentType,
        values.interviewFormat,
        values.authorName,
        values.authorRole,
        values.interviewerName,
        values.workflowStatus,
        values.isSearchable,
        values.scheduledAt,
        values.publishedAt,
        values.durationLabel,
        values.topic,
        values.newsOrigin,
        values.sourceName,
        values.newsSourceId,
        values.isFeatured,
        values.displayOrder,
        JSON.stringify(values.domains),
        values.categoryId,
        values.publicationMode, values.documentUrl, values.doi, values.journalTitle, values.volume, values.issue,
        values.pageRange, values.licenseLabel, values.peerReviewStatus, values.affiliations, JSON.stringify(values.authors),
        JSON.stringify(values.keywords), values.citationText, values.dataAvailability, values.ethicsStatement,
        values.authorContributions, values.fundingStatement, values.conflictStatement, values.acknowledgements,
        values.referencesHtml, values.preparationStatus,
        id,
      ],
    );
    await execute("DELETE FROM content_placements WHERE content_id = ?", [id]);
    if (values.workflowStatus === "live") await enforceOnScreenLimit(values.kind, id);
    const entry = await firstRow(`${contentSelect} WHERE content_entries.id = ?`, [id]);
    return json(contentView(entry!));
  }

  const approveMatch = path.match(/^admin\/content\/(\d+)\/approve$/);
  if (request.method === "POST" && approveMatch) {
    const user = await authorize(request);
    const id = Number(approveMatch[1]);
    const existing = await firstRow("SELECT id, kind, workflow_status, display_order FROM content_entries WHERE id = ?", [id]);
    if (!existing) throw new ApiError(404, "Content entry not found");
    requireApprovalAuthority(user, String(existing.kind));
    await execute(
      "UPDATE content_entries SET workflow_status = 'record', is_published = 1, is_searchable = 1, display_order = 0, review_comment = '' WHERE id = ?",
      [id],
    );
    const entry = await firstRow(`${contentSelect} WHERE content_entries.id = ?`, [id]);
    return json(contentView(entry!));
  }

  const placementMatch = path.match(/^admin\/content\/(\d+)\/placement$/);
  if (request.method === "POST" && placementMatch) {
    const user = await authorize(request);
    const id = Number(placementMatch[1]);
    const existing = await firstRow("SELECT id, kind, workflow_status FROM content_entries WHERE id = ?", [id]);
    if (!existing) throw new ApiError(404, "Content entry not found");
    const kind = String(existing.kind);
    const body = await readJson(request);
    const action = optionalString(body.action, 24);
    if (action === "move_earlier" || action === "move_later") {
      requireContentPermission(user, kind, "manage_placement");
      if (String(existing.workflow_status) !== "live") {
        throw new ApiError(409, "Only OnScreen records can be reordered");
      }
      await moveOnScreenEntry(kind, id, action === "move_earlier" ? -1 : 1);
      const entry = await firstRow(`${contentSelect} WHERE content_entries.id = ?`, [id]);
      return json(contentView(entry!));
    }
    const targetByAction: Record<string, [string, number, number]> = {
      onscreen: ["live", 1, 1],
      publish: ["record", 1, 1],
      unpublish: ["non_searchable", 0, 0],
      restore: ["non_searchable", 0, 0],
    };
    const target = targetByAction[action];
    if (!target) throw new ApiError(422, "Choose a valid publishing action");
    requireContentPermission(user, kind, action === "onscreen" ? "manage_placement" : action === "publish" ? "publish" : action === "unpublish" ? "unpublish" : "delete_restore");
    const currentStatus = String(existing.workflow_status);
    if (action === "onscreen" && !["live", "record"].includes(currentStatus)) {
      throw new ApiError(409, "Publish this approved record before placing it OnScreen");
    }
    if (action === "publish" && !["live", "record", "non_searchable", "upcoming"].includes(currentStatus)) {
      throw new ApiError(409, "Only approved records can be published");
    }
    if (action === "unpublish" && !["live", "record"].includes(currentStatus)) {
      throw new ApiError(409, "Only published records can be unpublished");
    }
    if (action === "restore" && currentStatus !== "deleted") {
      throw new ApiError(409, "Only deleted records can be restored");
    }
    await execute(
      "UPDATE content_entries SET workflow_status = ?, is_published = ?, is_searchable = ? WHERE id = ?",
      [target[0], target[1], target[2], id],
    );
    if (action === "unpublish") await execute("DELETE FROM content_placements WHERE content_id = ?", [id]);
    if (target[0] !== "live") {
      await execute("UPDATE content_entries SET display_order = 0 WHERE id = ?", [id]);
      await normalizeOnScreenOrder(kind);
    }
    if (action === "onscreen") await enforceOnScreenLimit(kind, id);
    const entry = await firstRow(`${contentSelect} WHERE content_entries.id = ?`, [id]);
    return json(contentView(entry!));
  }

  const returnMatch = path.match(/^admin\/content\/(\d+)\/return$/);
  if (request.method === "POST" && returnMatch) {
    const user = await authorize(request);
    const id = Number(returnMatch[1]);
    const existing = await firstRow("SELECT id, kind FROM content_entries WHERE id = ?", [id]);
    if (!existing) throw new ApiError(404, "Content entry not found");
    requireApprovalAuthority(user, String(existing.kind));
    const body = await readJson(request);
    const comment = requiredString(body.comment, "Return comment", 2, 1000);
    await execute(
      "UPDATE content_entries SET workflow_status = 'returned', is_published = 0, is_searchable = 0, review_comment = ? WHERE id = ?",
      [comment, id],
    );
    await execute("DELETE FROM content_placements WHERE content_id = ?", [id]);
    const entry = await firstRow(`${contentSelect} WHERE content_entries.id = ?`, [id]);
    return json(contentView(entry!));
  }

  const uploadResponse = await handleAdminContentUploadRoutes(request, path);
  if (uploadResponse) return uploadResponse;

  return undefined;
};
