import { booleanFromDb, execute, executeBatch, firstRow, numberValue, rows, stringValue } from "./database";
import { siteExecute, siteFirstRow } from "./siteDatabase";
import { standardizeMembershipFieldLabel, type MembershipFieldType, type MembershipFormSection } from "../../app/data/membershipForm";
import {
  ApiError,
  booleanValue,
  emailValue,
  integerValue,
  json,
  optionalString,
  readJson,
  requiredString,
} from "./http";
import { authorizePermission } from "./security";
import { clearMemberVisibility, reorderMemberList, setMemberVisibility } from "./memberPositions";
import {
  approveMembershipApplication,
  changeMemberActivation,
  recoverDeletedMember,
  rejectMembershipApplication,
} from "./modules/membership/membershipLifecycleService";
import { memberView, membershipFormView, membershipIdView, membershipRequestView } from "./serializers";
const memberAdminSelect = `SELECT members.*, admin_users.id AS admin_user_id,
  admin_users.is_active AS admin_login_active, admin_users.is_super_admin AS admin_is_super_admin,
  GROUP_CONCAT(DISTINCT CASE WHEN roles.is_deleted = 0 THEN roles.name END) AS admin_roles_csv
  FROM members
  LEFT JOIN admin_users ON admin_users.username = members.email OR admin_users.secondary_email = members.email
  LEFT JOIN user_roles ON user_roles.user_id = admin_users.id
  LEFT JOIN roles ON roles.id = user_roles.role_id`;

const memberWithAdminView = async (memberId: number) => {
  const member = await firstRow(`${memberAdminSelect} WHERE members.id = ? GROUP BY members.id`, [memberId]);
  if (!member) throw new ApiError(404, "Member not found");
  return memberView(member);
};

const parseDate = (value: unknown) => {
  const text = requiredString(value, "Start date", 10, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new ApiError(422, "Start date is invalid");
  const date = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== text) {
    throw new ApiError(422, "Start date is invalid");
  }
  return date;
};

const fieldTypes: MembershipFieldType[] = ["text", "email", "url", "textarea", "select", "radio", "multiselect", "checkbox"];
const optionFieldTypes: MembershipFieldType[] = ["select", "radio", "multiselect"];

const parseMembershipSections = (value: unknown) => {
  if (!Array.isArray(value) || !value.length || value.length > 12) {
    throw new ApiError(422, "At least one form section is required");
  }
  const seen = new Set<string>();
  const sections = value.map((sectionValue, sectionIndex) => {
    if (!sectionValue || typeof sectionValue !== "object") throw new ApiError(422, "A form section is invalid");
    const section = sectionValue as Record<string, unknown>;
    const fieldsValue = section.fields;
    if (!Array.isArray(fieldsValue) || !fieldsValue.length || fieldsValue.length > 20) {
      throw new ApiError(422, "Each form section needs at least one field");
    }
    return {
      id: optionalString(section.id, 80) || `section-${sectionIndex + 1}`,
      title: requiredString(section.title, "Section title", 2, 120),
      description: optionalString(section.description, 300),
      fields: fieldsValue.map((fieldValue) => {
        if (!fieldValue || typeof fieldValue !== "object") throw new ApiError(422, "A form field is invalid");
        const field = fieldValue as Record<string, unknown>;
        const id = requiredString(field.id, "Field key", 2, 64);
        if (!/^[a-z][a-z0-9_]*$/.test(id) || seen.has(id)) throw new ApiError(422, `Field key ${id} is invalid or duplicated`);
        seen.add(id);
        const type = fieldTypes.includes(field.type as MembershipFieldType) ? field.type as MembershipFieldType : "text";
        const rawOptions = Array.isArray(field.options) ? field.options : [];
        const options = rawOptions.slice(0, 30).map((option) => requiredString(option, "Field option", 1, 120));
        if (optionFieldTypes.includes(type) && !options.length) throw new ApiError(422, `${id} needs at least one option`);
        return {
          id,
          label: standardizeMembershipFieldLabel(requiredString(field.label, "Field label", 2, 240)),
          type,
          required: booleanValue(field.required),
          placeholder: optionalString(field.placeholder, 300),
          helpText: optionalString(field.helpText, 500),
          options,
          locked: ["full_name", "first_name", "last_name", "email"].includes(id),
        };
      }),
    } satisfies MembershipFormSection;
  });
  if (!seen.has("email")) throw new ApiError(422, "email is required in the form");
  if (!seen.has("full_name") && !(seen.has("first_name") && seen.has("last_name"))) {
    throw new ApiError(422, "The form needs full_name or both first_name and last_name");
  }
  return sections;
};

export const handleAdminMembershipRoutes = async (request: Request, path: string) => {
  if (request.method === "GET" && path === "admin/membership-form") {
    await authorizePermission(request, "membership.form.manage");
    return json(membershipFormView(await siteFirstRow("SELECT * FROM membership_form_settings WHERE id = 1")));
  }

  if (request.method === "PUT" && path === "admin/membership-form") {
    await authorizePermission(request, "membership.form.manage");
    const body = await readJson(request);
    const sections = parseMembershipSections(body.sections);
    await siteExecute(
      `UPDATE membership_form_settings SET
        title = ?, introduction = ?, confirmation = ?, submit_label = ?, is_open = ?, sections_json = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = 1`,
      [
        requiredString(body.title, "Form title", 2, 160),
        optionalString(body.introduction, 1200),
        requiredString(body.confirmation, "Confirmation message", 2, 1200),
        requiredString(body.submitLabel, "Submit label", 2, 80),
        booleanValue(body.isOpen, true),
        JSON.stringify(sections),
      ],
    );
    return json(membershipFormView(await siteFirstRow("SELECT * FROM membership_form_settings WHERE id = 1")));
  }

  if (request.method === "GET" && path === "admin/membership-id") {
    await authorizePermission(request, "membership.id.configure");
    return json(membershipIdView((await firstRow("SELECT * FROM membership_id_settings WHERE id = 1"))!));
  }

  if (request.method === "PUT" && path === "admin/membership-id") {
    await authorizePermission(request, "membership.id.configure");
    const body = await readJson(request);
    const yearDigits = integerValue(body.year_digits, "Year digits", 2, 4, 4);
    if (yearDigits !== 2 && yearDigits !== 4) throw new ApiError(422, "Year digits must be 2 or 4");
    await execute(
      `UPDATE membership_id_settings SET
        prefix = ?, separator = ?, digits = ?, include_year = ?, year_digits = ?, next_number = ?
      WHERE id = 1`,
      [
        requiredString(body.prefix, "Prefix", 1, 32),
        optionalString(body.separator, 3),
        integerValue(body.digits, "Digits", 3, 10, 5),
        booleanValue(body.include_year, true),
        yearDigits,
        integerValue(body.next_number, "Next number", 1, 999_999_999, 1),
      ],
    );
    return json(membershipIdView((await firstRow("SELECT * FROM membership_id_settings WHERE id = 1"))!));
  }

  if (request.method === "GET" && path === "admin/membership-requests") {
    await authorizePermission(request, "membership.application.view");
    const requests = await rows("SELECT * FROM membership_requests ORDER BY submitted_at DESC");
    return json(await Promise.all(requests.map(async (membershipRequest) => membershipRequestView(
      membershipRequest,
      await rows("SELECT * FROM membership_request_answers WHERE request_id = ? ORDER BY id", [numberValue(membershipRequest.id)]),
    ))));
  }

  const reviewMatch = path.match(/^admin\/membership-requests\/(\d+)$/);
  if (request.method === "PUT" && reviewMatch) {
    await authorizePermission(request, "membership.application.review");
    const requestId = Number(reviewMatch[1]);
    const application = await firstRow("SELECT id, is_deleted FROM membership_requests WHERE id = ?", [requestId]);
    if (!application) throw new ApiError(404, "Membership request not found");
    if (booleanFromDb(application.is_deleted)) throw new ApiError(409, "Deleted applications cannot be reviewed");
    const body = await readJson(request);
    const status = body.status === "pending" ? "pending" : "under_review";
    const sectionReviews = body.section_reviews && typeof body.section_reviews === "object" && !Array.isArray(body.section_reviews) ? body.section_reviews : {};
    await execute("UPDATE membership_requests SET status = ?, review_notes = ?, section_reviews_json = ? WHERE id = ?", [status, optionalString(body.review_notes, 10000), JSON.stringify(sectionReviews), requestId]);
    const saved = (await firstRow("SELECT * FROM membership_requests WHERE id = ?", [requestId]))!;
    return json(await membershipRequestView(saved, await rows("SELECT * FROM membership_request_answers WHERE request_id = ? ORDER BY id", [requestId])));
  }

  const approveMatch = path.match(/^admin\/membership-requests\/(\d+)\/approve$/);
  if (request.method === "POST" && approveMatch) {
    const user = await authorizePermission(request, "membership.application.decide");
    const requestId = Number(approveMatch[1]);
    const application = await firstRow("SELECT * FROM membership_requests WHERE id = ?", [requestId]);
    if (!application) throw new ApiError(404, "Membership request not found");
    if (booleanFromDb(application.is_deleted)) throw new ApiError(409, "Deleted applications cannot be approved");
    const existing = await firstRow("SELECT * FROM members WHERE request_id = ?", [requestId]);
    if (existing) return json(memberView(existing));

    const body = await readJson(request);
    const startDate = parseDate(body.start_date);
    const tenureMonths = integerValue(body.tenure_months, "Tenure", 1, 120, 12);
    const paymentStatus = body.payment_status === "paid" ? "paid" : "pending";
    const publicVisibility = body.public_visibility ?? "none";
    await approveMembershipApplication({
      request, actor: user, application: application as Record<string, unknown>, requestId,
      startDate, tenureMonths, paymentStatus,
      paymentReference: optionalString(body.payment_reference, 160),
      publicVisibility, replacementMemberId: body.replace_member_id,
    });
    const member = await firstRow("SELECT * FROM members WHERE request_id = ?", [requestId]);
    return json(memberView(member!));
  }

  const rejectMatch = path.match(/^admin\/membership-requests\/(\d+)\/reject$/);
  if (request.method === "POST" && rejectMatch) {
    const user = await authorizePermission(request, "membership.application.decide");
    const requestId = Number(rejectMatch[1]);
    const application = await firstRow("SELECT * FROM membership_requests WHERE id = ?", [requestId]);
    if (!application) {
      throw new ApiError(404, "Membership request not found");
    }
    if (booleanFromDb(application.is_deleted)) throw new ApiError(409, "Deleted applications cannot be rejected");
    await rejectMembershipApplication({
      request, actor: user, application: application as Record<string, unknown>, requestId,
    });
    return json({ status: "rejected" });
  }

  const deleteApplicationMatch = path.match(/^admin\/membership-requests\/(\d+)\/delete$/);
  if (request.method === "POST" && deleteApplicationMatch) {
    const user = await authorizePermission(request, "membership.application.decide");
    if (!user.is_super_admin) throw new ApiError(403, "Only the Super Admin can delete applications");
    const requestId = Number(deleteApplicationMatch[1]);
    if (!await firstRow("SELECT id FROM membership_requests WHERE id = ?", [requestId])) {
      throw new ApiError(404, "Membership request not found");
    }
    const body = await readJson(request);
    const reason = requiredString(body.reason, "Deletion reason", 3, 1000);
    await execute(
      "UPDATE membership_requests SET is_deleted = 1, deletion_reason = ?, deleted_at = CURRENT_TIMESTAMP, deleted_by = ? WHERE id = ?",
      [reason, user.id, requestId],
    );
    const deleted = (await firstRow("SELECT * FROM membership_requests WHERE id = ?", [requestId]))!;
    const answers = await rows("SELECT * FROM membership_request_answers WHERE request_id = ? ORDER BY id", [requestId]);
    return json(membershipRequestView(deleted, answers));
  }

  if (request.method === "GET" && path === "admin/members") {
    const current = await authorizePermission(request, "membership.member.edit");
    const parameters = new URL(request.url).searchParams;
    const status = parameters.get("status");
    const expired = parameters.get("expired") === "true";
    const sortColumn = parameters.get("sort_by") === "date" ? "members.start_date" : "members.membership_id";
    const sortDirection = parameters.get("sort_order") === "desc" ? "DESC" : "ASC";
    const condition = status === "deleted"
      ? "members.is_deleted = 1"
      : status === "deactivated"
      ? "members.is_deleted = 0 AND members.is_active = 0 AND members.end_date >= date('now')"
      : status === "expired" || expired
        ? "members.is_deleted = 0 AND members.end_date < date('now')"
        : status === "inactive"
          ? "(members.is_deleted = 1 OR members.is_active = 0 OR members.end_date < date('now'))"
          : status === "admins"
            ? "(admin_users.is_super_admin = 1 OR roles.id IS NOT NULL)"
        : status === "about"
          ? "members.is_deleted = 0 AND members.is_active = 1 AND members.end_date >= date('now') AND members.show_on_about = 1"
          : status === "team"
            ? "members.is_deleted = 0 AND members.is_active = 1 AND members.end_date >= date('now') AND members.show_on_team = 1 AND members.show_on_about = 0"
        : "members.is_deleted = 0 AND members.is_active = 1 AND members.end_date >= date('now')";
    if (status === "admins" && !current.is_super_admin) throw new ApiError(403, "Only the Super Admin can view Admin Members");
    const orderClause = status === "about" || status === "team"
      ? "members.display_order ASC, members.id ASC"
      : `${sortColumn} ${sortDirection}, members.id ${sortDirection}`;
    return json((await rows(
      `${memberAdminSelect} WHERE ${condition} GROUP BY members.id ORDER BY ${orderClause}`,
    )).map(memberView));
  }

  const memberListOrderMatch = path.match(/^admin\/member-lists\/(about|team)\/order$/);
  if (request.method === "PUT" && memberListOrderMatch) {
    await authorizePermission(request, "membership.profile.manage_visibility");
    const body = await readJson(request);
    const list = memberListOrderMatch[1] as "about" | "team";
    await reorderMemberList(list, body.member_ids);
    const condition = list === "about" ? "show_on_about = 1" : "show_on_team = 1 AND show_on_about = 0";
    return json((await rows(
      `SELECT * FROM members WHERE ${condition} AND is_deleted = 0 AND is_active = 1 AND end_date >= date('now') ORDER BY display_order ASC, id ASC`,
    )).map(memberView));
  }

  const activationMatch = path.match(/^admin\/members\/(\d+)\/activation$/);
  if (request.method === "PUT" && activationMatch) {
    const user = await authorizePermission(request, "membership.member.change_status");
    if (!user.is_super_admin) throw new ApiError(403, "Only the Super Admin can change membership activation");
    const memberId = Number(activationMatch[1]);
    const member = await firstRow("SELECT * FROM members WHERE id = ? AND is_deleted = 0", [memberId]);
    if (!member) throw new ApiError(404, "Member not found");
    const body = await readJson(request);
    const isActive = booleanValue(body.is_active);
    const reason = isActive ? "" : requiredString(body.reason, "Deactivation reason", 3, 1000);
    const linkedUsers = await rows("SELECT id, is_super_admin FROM admin_users WHERE username = ? OR secondary_email = ?", [stringValue(member.email), stringValue(member.email)]);
    if (!isActive && linkedUsers.some((linked) => booleanFromDb(linked.is_super_admin))) throw new ApiError(409, "The Super Admin account cannot be deactivated here");
    if (isActive && stringValue(member.end_date) < new Date().toISOString().slice(0, 10)) throw new ApiError(409, "An expired membership cannot be reactivated");
    await changeMemberActivation({
      request, actor: user, member: member as Record<string, unknown>, memberId, isActive, reason,
    });
    return json(await memberWithAdminView(memberId));
  }

  const emailMatch = path.match(/^admin\/members\/(\d+)\/email$/);
  if (request.method === "PUT" && emailMatch) {
    const current = await authorizePermission(request, "membership.member.change_email");
    if (!current.is_super_admin) throw new ApiError(403, "Only the Super Admin can change member email addresses");
    const memberId = Number(emailMatch[1]);
    const member = await firstRow("SELECT id, request_id, email FROM members WHERE id = ? AND is_deleted = 0", [memberId]);
    if (!member) throw new ApiError(404, "Member not found");
    const email = emailValue((await readJson(request)).email);
    const previousEmail = stringValue(member.email).toLowerCase();
    if (email === previousEmail) return json(await memberWithAdminView(memberId));
    if (await firstRow("SELECT id FROM members WHERE id != ? AND email = ?", [memberId, email])) throw new ApiError(409, "That email is already used by another member");
    const linkedUsers = await rows("SELECT id, sa_slot FROM admin_users WHERE username = ? OR secondary_email = ?", [previousEmail, previousEmail]);
    if (linkedUsers.some((linked) => stringValue(linked.sa_slot) === "primary")) {
      throw new ApiError(409, "Use Protected Access > Super Admins to change the Primary Super Admin login E-mail");
    }
    const linkedIds = new Set(linkedUsers.map((linked) => numberValue(linked.id)));
    const conflicts = await rows("SELECT id FROM admin_users WHERE username = ? OR secondary_email = ?", [email, email]);
    if (conflicts.some((conflict) => !linkedIds.has(numberValue(conflict.id)))) throw new ApiError(409, "That email is already linked to another admin user");
    const statements = [
      { sql: "UPDATE members SET email = ? WHERE id = ?", args: [email, memberId] },
      { sql: "UPDATE membership_requests SET email = ? WHERE id = ?", args: [email, numberValue(member.request_id)] },
      ...linkedUsers.map((linked) => ({ sql: "UPDATE admin_users SET username = CASE WHEN username = ? THEN ? ELSE username END, secondary_email = CASE WHEN secondary_email = ? THEN ? ELSE secondary_email END WHERE id = ?", args: [previousEmail, email, previousEmail, email, numberValue(linked.id)] })),
    ];
    await executeBatch(statements);
    return json(await memberWithAdminView(memberId));
  }

  const memberMatch = path.match(/^admin\/members\/(\d+)$/);
  if (request.method === "DELETE" && memberMatch) {
    const user = await authorizePermission(request, "membership.member.change_status");
    if (!user.is_super_admin) throw new ApiError(403, "Only the Super Admin can delete member records");
    const memberId = Number(memberMatch[1]);
    const member = await firstRow("SELECT id, membership_id, email FROM members WHERE id = ? AND is_deleted = 0", [memberId]);
    if (!member) throw new ApiError(404, "Member not found");
    const linkedUsers = await rows("SELECT id, is_super_admin FROM admin_users WHERE username = ? OR secondary_email = ?", [stringValue(member.email), stringValue(member.email)]);
    if (linkedUsers.some((linked) => booleanFromDb(linked.is_super_admin))) throw new ApiError(409, "The Super Admin account cannot be deleted here");
    await clearMemberVisibility(memberId);
    await execute(
      "UPDATE members SET is_deleted = 1, deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, is_active = 0, show_on_about = 0, show_on_team = 0 WHERE id = ?",
      [user.id, memberId],
    );
    for (const linkedUser of linkedUsers) {
      await execute("DELETE FROM user_roles WHERE user_id = ?", [Number(linkedUser.id)]);
      await execute("UPDATE admin_users SET is_active = 0 WHERE id = ?", [Number(linkedUser.id)]);
      await execute("UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE user_id = ? AND ended_at IS NULL", [Number(linkedUser.id)]);
    }
    return json({ status: "deleted", id: memberId, membership_id: stringValue(member.membership_id) });
  }

  const restoreMemberMatch = path.match(/^admin\/members\/(\d+)\/restore$/);
  if (request.method === "POST" && restoreMemberMatch) {
    const user = await authorizePermission(request, "membership.member.change_status");
    if (!user.is_super_admin) throw new ApiError(403, "Only the Super Admin can recover deleted member records");
    const memberId = Number(restoreMemberMatch[1]);
    const member = await firstRow("SELECT * FROM members WHERE id = ?", [memberId]);
    if (!member) throw new ApiError(404, "Member not found");
    if (!booleanFromDb(member.is_deleted)) throw new ApiError(409, "Only a deleted member can be recovered");
    await recoverDeletedMember({
      request, actor: user, member: member as Record<string, unknown>, memberId,
    });
    return json(await memberWithAdminView(memberId));
  }

  const profileMatch = path.match(/^admin\/members\/(\d+)\/profile$/);
  if (request.method === "PUT" && profileMatch) {
    const user = await authorizePermission(request, "membership.member.edit");
    const memberId = Number(profileMatch[1]);
    const currentMember = await firstRow("SELECT id FROM members WHERE id = ? AND is_deleted = 0", [memberId]);
    if (!currentMember) {
      throw new ApiError(404, "Member not found");
    }
    const body = await readJson(request);
    const profileDraft = {
      profile_image_url: optionalString(body.profile_image_url, 1000), gnsrl_role: optionalString(body.gnsrl_role, 160),
      short_bio: optionalString(body.short_bio, 600), linkedin_url: optionalString(body.linkedin_url, 1000),
      mobile: optionalString(body.mobile, 80), region: optionalString(body.region, 160),
      current_role: optionalString(body.current_role, 160), organization: optionalString(body.organization, 200),
      pathway: optionalString(body.pathway, 120) || "Membership",
      research_domains: Array.isArray(body.research_domains) ? body.research_domains.slice(0, 12).map((value) => optionalString(value, 120)).filter(Boolean) : [],
    };
    if (user.is_super_admin || user.permissions.includes("membership.profile.approve")) {
      await execute(`UPDATE members SET profile_image_url = ?, gnsrl_role = ?, short_bio = ?, linkedin_url = ?, mobile = ?, region = ?, current_role = ?, organization = ?, pathway = ?, research_domains_json = ?, profile_status = 'approved', profile_draft_json = '' WHERE id = ?`, [profileDraft.profile_image_url, profileDraft.gnsrl_role, profileDraft.short_bio, profileDraft.linkedin_url, profileDraft.mobile, profileDraft.region, profileDraft.current_role, profileDraft.organization, profileDraft.pathway, JSON.stringify(profileDraft.research_domains), memberId]);
    } else {
      await execute("UPDATE members SET profile_status = 'pending_approval', profile_draft_json = ? WHERE id = ?", [JSON.stringify(profileDraft), memberId]);
    }
    return json(await memberWithAdminView(memberId));
  }

  const visibilityMatch = path.match(/^admin\/members\/(\d+)\/visibility$/);
  if (request.method === "PUT" && visibilityMatch) {
    await authorizePermission(request, "membership.profile.manage_visibility");
    const memberId = Number(visibilityMatch[1]);
    const member = await firstRow("SELECT id FROM members WHERE id = ? AND is_deleted = 0 AND is_active = 1 AND end_date >= date('now')", [memberId]);
    if (!member) throw new ApiError(404, "Only an active existing member can be displayed publicly");
    const body = await readJson(request);
    await setMemberVisibility(memberId, body.public_visibility, body.replace_member_id);
    return json(await memberWithAdminView(memberId));
  }

  const approveProfileMatch = path.match(/^admin\/members\/(\d+)\/profile\/approve$/);
  if (request.method === "POST" && approveProfileMatch) {
    await authorizePermission(request, "membership.profile.approve");
    const memberId = Number(approveProfileMatch[1]);
    const member = await firstRow("SELECT * FROM members WHERE id = ? AND is_deleted = 0", [memberId]);
    if (!member) throw new ApiError(404, "Member not found");
    let draft: Record<string, unknown> = {};
    try { draft = JSON.parse(stringValue(member.profile_draft_json) || "{}"); } catch { draft = {}; }
    await execute(`UPDATE members SET profile_image_url = ?, gnsrl_role = ?, short_bio = ?, linkedin_url = ?, mobile = ?, region = ?, current_role = ?, organization = ?, pathway = ?, research_domains_json = ?, profile_status = 'approved', profile_draft_json = '' WHERE id = ?`, [optionalString(draft.profile_image_url, 1000), optionalString(draft.gnsrl_role, 160), optionalString(draft.short_bio, 600), optionalString(draft.linkedin_url, 1000), optionalString(draft.mobile, 80), optionalString(draft.region, 160), optionalString(draft.current_role, 160), optionalString(draft.organization, 200), optionalString(draft.pathway, 120) || "Membership", JSON.stringify(Array.isArray(draft.research_domains) ? draft.research_domains : []), memberId]);
    return json(await memberWithAdminView(memberId));
  }

  return undefined;
};
