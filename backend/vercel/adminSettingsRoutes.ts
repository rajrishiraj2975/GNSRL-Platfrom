import { firstRow, rows, stringValue } from "./database";
import { siteFirstRow, siteRows } from "./siteDatabase";
import {
  ApiError,
  booleanValue,
  emailValue,
  json,
  optionalString,
  readJson,
  requiredString,
} from "./http";
import { authorizeAnyPermission, authorizePermission, requirePermission } from "./security";
import { contactEnquiryView, contactView, legalView, partnershipSettingsView, socialView } from "./serializers";
import { executeAuditedMutation } from "./transactionalEvents";
import { formatSystemSender, renderTestTemplate, resolveEmailTestRecipient, sendTestEmail } from "./emailTestService";

export const handleAdminSettingsRoutes = async (request: Request, path: string) => {
  if (request.method === "GET" && path === "admin/partnerships") {
    await authorizePermission(request, "website.settings.edit");
    return json(partnershipSettingsView(await firstRow("SELECT * FROM partnership_settings WHERE id = 1")));
  }

  if (request.method === "PUT" && path === "admin/partnerships") {
    const current = await authorizePermission(request, "website.settings.edit");
    const body = await readJson(request);
    if (!Array.isArray(body.partners) || body.partners.length > 50) {
      throw new ApiError(422, "Partners must be a list of no more than 50 organizations");
    }
    const seen = new Set<string>();
    const partners = body.partners.map((entry, index) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new ApiError(422, `Partner ${index + 1} is invalid`);
      }
      const partner = entry as Record<string, unknown>;
      const id = requiredString(partner.id, "Partner ID", 2, 80);
      if (!/^[a-zA-Z0-9_-]+$/.test(id) || seen.has(id)) throw new ApiError(422, "Partner IDs must be unique");
      seen.add(id);
      return {
        id,
        name: requiredString(partner.name, "Partner name", 2, 160),
        logoUrl: optionalString(partner.logoUrl, 500),
        websiteUrl: optionalString(partner.websiteUrl, 500),
        isVisible: booleanValue(partner.isVisible, true),
        category: optionalString(partner.category, 120),
        startDate: optionalString(partner.startDate, 10),
        endDate: optionalString(partner.endDate, 10),
        status: ["existing", "application", "expired"].includes(String(partner.status)) ? String(partner.status) : "existing",
      };
    });
    const categories = Array.isArray(body.categories) ? body.categories.slice(0, 40).map((value) => requiredString(value, "Partnership category", 2, 120)) : [];
    await executeAuditedMutation({
      statements: [{
        sql: "UPDATE partnership_settings SET is_visible = ?, partners_json = ?, categories_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1",
        args: [booleanValue(body.isVisible) ? 1 : 0, JSON.stringify(partners), JSON.stringify(categories)],
      }],
      user: current,
      request,
      audit: { action: "Updated", area: "Partners", summary: `${current.full_name || current.username} updated partnership settings.`, method: "PUT", path },
    });
    return json(partnershipSettingsView(await firstRow("SELECT * FROM partnership_settings WHERE id = 1")));
  }

  if (request.method === "GET" && path === "admin/contact") {
    await authorizePermission(request, "contact.details.edit");
    return json(contactView((await siteFirstRow("SELECT * FROM contact_settings WHERE id = 1"))!));
  }

  if (request.method === "POST" && path === "admin/contact/test-email") {
    const current = await authorizePermission(request, "contact.details.edit");
    requirePermission(current, "notifications.email.test_send");
    const body = await readJson(request);
    const recipient = await resolveEmailTestRecipient(body.member_id);
    const route = requiredString(body.route, "Contact E-mail route", 2, 32);
    const definitions = {
      general: { field: "email", label: "General Enquiries" },
      partnership: { field: "partnership_email", label: "Partnership Enquiries" },
      membership: { field: "membership_email", label: "Membership Enquiries" },
    } as const;
    const definition = definitions[route as keyof typeof definitions];
    if (!definition) throw new ApiError(422, "Contact E-mail route must be general, partnership or membership");
    const contact = await siteFirstRow("SELECT * FROM contact_settings WHERE id = 1");
    const configuredAddress = stringValue(contact?.[definition.field] as never).trim();
    if (!configuredAddress) throw new ApiError(409, `Save the ${definition.label} E-mail Address before testing this route`);
    emailValue(configuredAddress);
    const setting = await firstRow("SELECT * FROM system_email_settings WHERE id = 1");
    return json(await sendTestEmail({
      request,
      user: current,
      recipient,
      requestId: body.request_id,
      context: { kind: "contact_route", key: route, label: `${definition.label} route` },
      sender: formatSystemSender(setting?.sender_name, setting?.sender_email),
      subject: `Test mail: GNSRL ${definition.label} route`,
      content: renderTestTemplate(
        `Dear {full_name},\n\nThis message confirms the saved ${definition.label} routing setup (${configuredAddress}) through the configured GNSRL System Sender.\n\nMembership ID: {membership_id}\nRegistration E-mail: {registration_email}\nMembership start date: {membership_start_date}\nMembership end date: {membership_end_date}\n\nGNSRL Administration`,
        recipient,
      ),
      replyTo: configuredAddress,
    }));
  }

  if (request.method === "PUT" && path === "admin/contact") {
    const current = await authorizePermission(request, "contact.details.edit");
    const body = await readJson(request);
    const email = optionalString(body.email, 160);
    if (email) emailValue(email);
    const partnershipEmail = optionalString(body.partnership_email, 160);
    const membershipEmail = optionalString(body.membership_email, 160);
    if (partnershipEmail) emailValue(partnershipEmail);
    if (membershipEmail) emailValue(membershipEmail);
    if (!Array.isArray(body.interest_options) || body.interest_options.length > 40) {
      throw new ApiError(422, "Areas of interest must be a list of no more than 40 options");
    }
    const identifiers = new Set<string>();
    const interestOptions = body.interest_options.map((entry, index) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new ApiError(422, `Area of interest ${index + 1} is invalid`);
      }
      const option = entry as Record<string, unknown>;
      const id = requiredString(option.id, "Area of interest ID", 2, 80);
      if (!/^[a-zA-Z0-9_]+$/.test(id) || identifiers.has(id)) {
        throw new ApiError(422, "Area of interest IDs must be unique and use letters, numbers or underscores");
      }
      identifiers.add(id);
      return {
        id,
        label: requiredString(option.label, "Area of interest label", 2, 160),
        is_enabled: booleanValue(option.is_enabled, true),
      };
    });
    if (interestOptions.length && !interestOptions.some((option) => option.is_enabled)) {
      throw new ApiError(422, "At least one area of interest must be enabled");
    }
    await executeAuditedMutation({
      statements: [{
        sql: `UPDATE contact_settings SET
          address = ?, mobile = ?, email = ?, partnership_email = ?, membership_email = ?, response_note = ?, interest_options_json = ?,
          show_address = ?, show_mobile = ?, show_email = ? WHERE id = 1`,
        args: [
          optionalString(body.address, 1000),
          optionalString(body.mobile, 80),
          email,
          partnershipEmail,
          membershipEmail,
          optionalString(body.response_note, 300),
          JSON.stringify(interestOptions),
          booleanValue(body.show_address) ? 1 : 0,
          booleanValue(body.show_mobile),
          booleanValue(body.show_email),
        ],
      }],
      user: current,
      request,
      audit: { action: "Updated", area: "Contact Details", summary: `${current.full_name || current.username} updated public Contact details.`, method: "PUT", path },
    });
    return json(contactView((await siteFirstRow("SELECT * FROM contact_settings WHERE id = 1"))!));
  }

  if (request.method === "GET" && path === "admin/contact-enquiries") {
    await authorizePermission(request, "contact.enquiry.view");
    const url = new URL(request.url);
    const status = (url.searchParams.get("status") ?? "").trim();
    const interest = (url.searchParams.get("interest") ?? "").trim();
    const allowedStatuses = ["new", "in_review", "responded", "archived"];
    if (status && !allowedStatuses.includes(status)) throw new ApiError(422, "Contact enquiry status is invalid");
    const conditions: string[] = [];
    const args: string[] = [];
    if (status) {
      conditions.push("status = ?");
      args.push(status);
    }
    if (interest) {
      conditions.push("area_of_interest = ?");
      args.push(interest);
    }
    const where = conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
    return json((await rows(`SELECT * FROM contact_enquiries${where} ORDER BY submitted_at DESC`, args)).map(contactEnquiryView));
  }

  const enquiryMatch = path.match(/^admin\/contact-enquiries\/(\d+)$/);
  if (request.method === "PUT" && enquiryMatch) {
    const current = await authorizeAnyPermission(request, ["contact.enquiry.reply", "contact.enquiry.change_status"]);
    const body = await readJson(request);
    const status = requiredString(body.status, "Contact enquiry status", 2, 32);
    if (!["new", "in_review", "responded", "archived"].includes(status)) {
      throw new ApiError(422, "Contact enquiry status is invalid");
    }
    const enquiry = await firstRow("SELECT * FROM contact_enquiries WHERE id = ?", [Number(enquiryMatch[1])]);
    if (!enquiry) throw new ApiError(404, "Contact enquiry not found");
    const replyText = optionalString(body.reply_text, 10000);
    if (status !== String(enquiry.status)) requirePermission(current, "contact.enquiry.change_status");
    if (replyText !== String(enquiry.reply_text ?? "")) requirePermission(current, "contact.enquiry.reply");
    const enquiryId = Number(enquiryMatch[1]);
    await executeAuditedMutation({
      statements: [{ sql: "UPDATE contact_enquiries SET status = ?, reply_text = ?, replied_at = CASE WHEN ? = 'responded' THEN CURRENT_TIMESTAMP ELSE replied_at END WHERE id = ?", args: [status, replyText, status, enquiryId] }],
      user: current,
      request,
      audit: { action: "Changed status", area: "Contact Enquiries", summary: `${current.full_name || current.username} changed enquiry #${enquiryId} to ${status.replaceAll("_", " ")}.`, method: "PUT", path, targetId: String(enquiryId) },
    });
    return json(contactEnquiryView((await firstRow("SELECT * FROM contact_enquiries WHERE id = ?", [Number(enquiryMatch[1])]))!));
  }

  if (request.method === "GET" && path === "admin/social") {
    await authorizePermission(request, "website.social.edit");
    return json((await siteRows("SELECT * FROM social_links ORDER BY platform")).map(socialView));
  }

  const socialMatch = path.match(/^admin\/social\/([^/]+)$/);
  if (request.method === "PUT" && socialMatch) {
    const current = await authorizePermission(request, "website.social.edit");
    if (!await siteFirstRow("SELECT platform FROM social_links WHERE platform = ?", [socialMatch[1]])) {
      throw new ApiError(404, "Social platform not found");
    }
    const body = await readJson(request);
    await executeAuditedMutation({
      statements: [{ sql: "UPDATE social_links SET url = ?, is_visible = ? WHERE platform = ?", args: [optionalString(body.url, 500), booleanValue(body.is_visible), socialMatch[1]] }],
      user: current,
      request,
      audit: { action: "Updated", area: "Social Links", summary: `${current.full_name || current.username} updated the ${socialMatch[1]} website link.`, method: "PUT", path, targetId: socialMatch[1] },
    });
    return json(socialView((await siteFirstRow("SELECT * FROM social_links WHERE platform = ?", [socialMatch[1]]))!));
  }

  if (request.method === "GET" && path === "admin/legal") {
    await authorizePermission(request, "website.legal.edit");
    return json((await siteRows("SELECT * FROM legal_pages ORDER BY slug")).map(legalView));
  }

  if (request.method === "GET" && path === "admin/legal-history") {
    await authorizePermission(request, "website.legal.edit");
    const history = await siteRows("SELECT id, slug, title, is_visible, changed_at, changed_by FROM legal_page_history ORDER BY changed_at DESC");
    return json(await Promise.all(history.map(async (entry) => {
      const changedBy = entry.changed_by ? await firstRow(
        "SELECT display_name, full_name FROM admin_users WHERE id = ?",
        [Number(entry.changed_by)],
      ) : undefined;
      return {
        ...entry,
        changed_by_name: String(changedBy?.display_name || changedBy?.full_name || "System"),
      };
    })));
  }

  const legalMatch = path.match(/^admin\/legal\/([^/]+)$/);
  if (request.method === "PUT" && legalMatch) {
    const current = await authorizePermission(request, "website.legal.edit");
    const existing = await siteFirstRow("SELECT * FROM legal_pages WHERE slug = ?", [legalMatch[1]]);
    if (!existing) {
      throw new ApiError(404, "Legal page not found");
    }
    const body = await readJson(request);
    await executeAuditedMutation({
      statements: [
        { sql: "INSERT INTO legal_page_history(slug, title, content, is_visible, changed_by) VALUES (?, ?, ?, ?, ?)", args: [existing.slug, existing.title, existing.content, existing.is_visible, current.id] },
        { sql: "UPDATE legal_pages SET title = ?, content = ?, is_visible = ?, updated_at = CURRENT_TIMESTAMP WHERE slug = ?", args: [requiredString(body.title, "Title", 2, 160), optionalString(body.content, 100_000), booleanValue(body.is_visible, true), legalMatch[1]] },
      ],
      user: current,
      request,
      audit: { action: "Updated", area: "Legal Pages", summary: `${current.full_name || current.username} updated the ${legalMatch[1]} legal page and preserved its prior version.`, method: "PUT", path, targetId: legalMatch[1] },
    });
    return json(legalView((await siteFirstRow("SELECT * FROM legal_pages WHERE slug = ?", [legalMatch[1]]))!));
  }

  return undefined;
};
