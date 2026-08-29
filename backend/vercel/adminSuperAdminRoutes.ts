import {
  changePrimaryLoginEmail,
  evaluateSuperAdminMutation,
  setSecondaryLoginEmail,
  validateLoginIdentity,
  type SuperAdminCandidate,
  type SuperAdminRegistry,
} from "@gnsrl/access-control";
import type { Row } from "@libsql/client/web";
import { createHash, randomBytes } from "node:crypto";
import { firstRow, numberValue, rows, stringValue } from "./database";
import { ApiError, emailValue, integerValue, json, readJson, requiredString } from "./http";
import {
  authorize,
  hashPassword,
  passwordPolicyError,
  verifyPassword,
  type AuthorizedUser,
} from "./security";
import { executeAuditedMutation, type OutboxEvent } from "./transactionalEvents";
import { invitationExpiryHours, passwordSetupRules } from "./modules/adminAccess/adminOnboardingPolicy";
import { passwordChangedMail } from "./passwordChangedMail";

type SaSlot = "primary" | "secondary";

type SuperAdminContext = {
  user: AuthorizedUser;
  row: Row;
  slot: SaSlot;
};

const today = () => new Date().toISOString().slice(0, 10);
const displayName = (row: Row) => stringValue(row.display_name) || stringValue(row.full_name) || stringValue(row.username);

const requireSuperAdmin = async (request: Request, allowForcedPasswordChange = false): Promise<SuperAdminContext> => {
  const user = await authorize(request, undefined, { allowForcedPasswordChange });
  const row = await firstRow("SELECT * FROM admin_users WHERE id = ?", [user.id]);
  const slot = stringValue(row?.sa_slot);
  if (!user.is_super_admin || !row || !["primary", "secondary"].includes(slot)) {
    throw new ApiError(403, "A registered Super Admin slot is required");
  }
  return { user, row, slot: slot as SaSlot };
};

const reconfirm = (row: Row, value: unknown) => {
  const password = requiredString(value, "Current password", 8, 200);
  if (!verifyPassword(password, stringValue(row.password_hash))) {
    throw new ApiError(401, "Current password is incorrect");
  }
};

const registryRows = async () => rows(
  "SELECT * FROM admin_users WHERE sa_slot IN ('primary', 'secondary') ORDER BY CASE sa_slot WHEN 'primary' THEN 1 ELSE 2 END",
);

const registryFrom = (values: Row[]): SuperAdminRegistry => {
  const primary = values.find((row) => stringValue(row.sa_slot) === "primary");
  const secondary = values.find((row) => stringValue(row.sa_slot) === "secondary");
  if (!primary) throw new ApiError(409, "The protected Primary Super Admin slot is not bound");
  return { primaryUserId: numberValue(primary.id), secondaryUserId: secondary ? numberValue(secondary.id) : null };
};

const membershipJoin = `LEFT JOIN members AS member ON member.id = (
  SELECT latest.id FROM members AS latest
  WHERE (LOWER(latest.email) = LOWER(users.username)
    OR (TRIM(users.secondary_email) != '' AND LOWER(latest.email) = LOWER(users.secondary_email)))
  ORDER BY latest.is_deleted, date(latest.end_date) DESC, latest.id DESC LIMIT 1
)`;

const candidateRow = async (userId: number) => firstRow(
  `SELECT users.*, member.id AS member_id, member.membership_id, member.end_date AS membership_end_date,
    member.is_active AS member_is_active, member.is_deleted AS member_is_deleted
   FROM admin_users AS users ${membershipJoin} WHERE users.id = ?`,
  [userId],
);

const candidateModel = (row: Row): SuperAdminCandidate => {
  const membershipStatus = numberValue(row.member_is_deleted)
    ? "deleted"
    : !numberValue(row.member_is_active)
      ? "deactivated"
      : stringValue(row.membership_end_date) < today()
        ? "expired"
        : "active";
  return {
    userId: numberValue(row.id),
    membershipApproved: numberValue(row.member_id) > 0,
    membershipStatus,
    primaryEmailVerified: Boolean(numberValue(row.primary_email_verified)),
  };
};

const roleSnapshot = async (userId: number) => {
  const assigned = await rows(
    "SELECT name, permissions_json, approval_scopes_json FROM roles JOIN user_roles ON user_roles.role_id = roles.id WHERE user_roles.user_id = ? AND roles.is_deleted = 0 ORDER BY name",
    [userId],
  );
  const parse = (value: unknown) => {
    try { const parsed = JSON.parse(String(value ?? "[]")); return Array.isArray(parsed) ? parsed.map(String) : []; }
    catch { return []; }
  };
  return {
    roles: assigned.map((role) => stringValue(role.name)),
    permissions: [...new Set(assigned.flatMap((role) => parse(role.permissions_json)))],
    approvals: [...new Set(assigned.flatMap((role) => parse(role.approval_scopes_json)))],
  };
};

const mailValues = async (
  row: Row,
  slot: SaSlot | "none",
  accessIntro: string,
  changeSummary: string,
  status: string,
) => {
  const snapshot = await roleSnapshot(numberValue(row.id));
  const setting = await firstRow("SELECT sender_email, reply_to_email FROM system_email_settings WHERE id = 1");
  const loginEmails = [stringValue(row.username), stringValue(row.secondary_email)].filter(Boolean);
  const publicUrl = (process.env.PUBLIC_SITE_URL || "http://127.0.0.1:3001").replace(/\/$/, "");
  return {
    full_name: displayName(row),
    admin_level: slot === "primary" ? "Primary Super Admin" : slot === "secondary" ? "Second Super Admin" : "Administrator",
    role_names: snapshot.roles.join(", ") || "No ordinary roles assigned",
    permission_list: slot === "none" ? snapshot.permissions.join(", ") || "No delegated permissions" : "Complete Super Admin operational access",
    approval_scope_list: snapshot.approvals.join(", ") || (slot === "none" ? "None" : "All Super Admin approval areas"),
    access_status: status,
    access_effective_at: new Date().toISOString(),
    access_change_summary: changeSummary,
    access_intro: accessIntro,
    login_email_guidance: `Sign in using ${loginEmails.join(" or ")}. Only one Admin session can be active.`,
    admin_login_url: `${publicUrl}/admin`,
    support_email: stringValue(setting?.reply_to_email) || stringValue(setting?.sender_email) || stringValue(row.username),
  };
};

const accessMail = async (
  row: Row,
  slot: SaSlot | "none",
  recipients: readonly string[],
  intro: string,
  summary: string,
  status: string,
): Promise<OutboxEvent[]> => {
  const values = await mailValues(row, slot, intro, summary, status);
  return [...new Set(recipients.map((email) => email.trim().toLowerCase()).filter(Boolean))].map((recipient) => ({
    eventType: "email.workflow",
    aggregateType: "admin_access",
    aggregateId: numberValue(row.id),
    payload: { messageType: "admin_role_access_confirmation", recipient, values },
  }));
};

const invitationForCandidate = async (candidate: Row, actor: AuthorizedUser) => {
  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(Date.now() + invitationExpiryHours(process.env.ADMIN_INVITATION_HOURS) * 3_600_000).toISOString();
  const publicUrl = (process.env.PUBLIC_SITE_URL || "http://127.0.0.1:3001").replace(/\/$/, "");
  const setupUrl = `${publicUrl}/admin?setup_token=${encodeURIComponent(rawToken)}`;
  const snapshot = await roleSnapshot(numberValue(candidate.id));
  const setting = await firstRow("SELECT sender_email, reply_to_email FROM system_email_settings WHERE id = 1");
  const outbox: OutboxEvent = {
    eventType: "email.workflow",
    aggregateType: "admin_user",
    aggregateId: numberValue(candidate.id),
    eventKey: `second-sa-invitation:${candidate.id}:${tokenHash}`,
    payload: {
      messageType: "admin_access_invitation",
      recipient: stringValue(candidate.username),
      values: {
        full_name: displayName(candidate),
        registration_email: stringValue(candidate.username),
        membership_id: stringValue(candidate.membership_id),
        role_names: snapshot.roles.join(", ") || "Second Super Admin",
        assigned_by_name: actor.full_name || actor.username,
        password_setup_url: setupUrl,
        setup_link_expiry: expiresAt,
        password_rules: passwordSetupRules,
        support_email: stringValue(setting?.reply_to_email) || stringValue(setting?.sender_email) || stringValue(candidate.username),
      },
    },
  };
  return {
    setupUrl: /localhost|127\.0\.0\.1/.test(publicUrl) ? setupUrl : undefined,
    statements: [
      { sql: "UPDATE admin_invitations SET status = 'revoked' WHERE user_id = ? AND status = 'pending'", args: [numberValue(candidate.id)] },
      { sql: "INSERT INTO admin_invitations(user_id, token_hash, expires_at, created_by) VALUES (?, ?, ?, ?)", args: [numberValue(candidate.id), tokenHash, expiresAt, actor.id] },
    ],
    outbox,
  };
};

const slotView = (row: Row | undefined, slot: SaSlot) => row ? {
  sa_slot: slot,
  user_id: numberValue(row.id),
  full_name: displayName(row),
  primary_email: stringValue(row.username),
  secondary_email: stringValue(row.secondary_email),
  primary_email_verified: Boolean(numberValue(row.primary_email_verified)),
  force_password_change: Boolean(numberValue(row.force_password_change)),
  is_active: Boolean(numberValue(row.is_active)),
} : null;

const eligibleCandidates = async () => {
  const values = await rows(
    `SELECT users.*, member.id AS member_id, member.membership_id, member.end_date AS membership_end_date,
      member.is_active AS member_is_active, member.is_deleted AS member_is_deleted
     FROM admin_users AS users ${membershipJoin}
     WHERE users.sa_slot = 'none' AND users.is_super_admin = 0
       AND users.primary_email_verified = 1 AND member.id IS NOT NULL AND member.is_deleted = 0
       AND member.is_active = 1 AND date(member.end_date) >= date('now')
     ORDER BY COALESCE(NULLIF(users.display_name, ''), users.full_name), users.id`,
  );
  return values.map((row) => ({
    user_id: numberValue(row.id),
    full_name: displayName(row),
    primary_email: stringValue(row.username),
    membership_id: stringValue(row.membership_id),
    membership_end_date: stringValue(row.membership_end_date),
    onboarding_status: stringValue(row.invitation_status) === "active" && numberValue(row.is_active) && !numberValue(row.force_password_change) ? "established" : "invitation_required",
  }));
};

const listView = async (context: SuperAdminContext) => {
  const values = await registryRows();
  return {
    max_super_admins: 2,
    current_user_sa_slot: context.slot,
    can_manage_secondary: context.slot === "primary",
    slots: {
      primary: slotView(values.find((row) => stringValue(row.sa_slot) === "primary"), "primary"),
      secondary: slotView(values.find((row) => stringValue(row.sa_slot) === "secondary"), "secondary"),
    },
    eligible_candidates: context.slot === "primary" ? await eligibleCandidates() : [],
  };
};

const transactionConflict = (error: unknown): never => {
  const message = error instanceof Error ? error.message : "Super Admin access could not be changed";
  if (/login E-mail|secondary_email|username/i.test(message)) {
    throw new ApiError(409, "That E-mail is already linked to another Admin identity.");
  }
  if (/unique|two Super Admins|third super admin/i.test(message)) {
    throw new ApiError(409, "Super Admin access changed elsewhere. Refresh and try again.");
  }
  throw error;
};

export const handleAdminSuperAdminRoutes = async (request: Request, path: string) => {
  if (request.method === "GET" && path === "admin/super-admins") {
    return json(await listView(await requireSuperAdmin(request, true)));
  }

  if (request.method === "POST" && path === "admin/super-admins/secondary") {
    const context = await requireSuperAdmin(request);
    const body = await readJson(request);
    const values = await registryRows();
    const registry = registryFrom(values);
    if (String(context.user.id) !== String(registry.primaryUserId)) throw new ApiError(403, "Only the Primary Super Admin can appoint the Second Super Admin");
    reconfirm(context.row, body.current_password);
    const candidateId = integerValue(body.candidate_user_id, "Candidate", 1, Number.MAX_SAFE_INTEGER);
    const candidate = await candidateRow(candidateId);
    if (!candidate) throw new ApiError(404, "Candidate not found");
    const existingSecondary = values.find((row) => stringValue(row.sa_slot) === "secondary");
    const mutation = existingSecondary && body.replace_existing === true
      ? { kind: "replace" as const, targetUserId: numberValue(existingSecondary.id), candidate: candidateModel(candidate) }
      : { kind: "appoint" as const, candidate: candidateModel(candidate) };
    const decision = evaluateSuperAdminMutation({ actorUserId: context.user.id, recentAuthentication: true, registry, mutation });
    if (!decision.allowed) throw new ApiError(409, decision.message);
    const summary = existingSecondary
      ? `${displayName(existingSecondary)} was replaced by ${displayName(candidate)} as Second Super Admin.`
      : `${displayName(candidate)} was appointed as Second Super Admin.`;
    const invitationRequired = stringValue(candidate.invitation_status) !== "active"
      || !numberValue(candidate.is_active)
      || Boolean(numberValue(candidate.force_password_change));
    const invitation = invitationRequired ? await invitationForCandidate(candidate, context.user) : undefined;
    const statements = [
      ...(existingSecondary ? [
        { sql: "UPDATE admin_users SET is_super_admin = 0, sa_slot = 'none' WHERE id = ? AND sa_slot = 'secondary'", args: [numberValue(existingSecondary.id)] },
        ...(stringValue(existingSecondary.invitation_status) === "pending" ? [
          { sql: "UPDATE admin_invitations SET status = 'revoked' WHERE user_id = ? AND status = 'pending'", args: [numberValue(existingSecondary.id)] },
          { sql: "UPDATE admin_users SET invitation_status = 'revoked', force_password_change = 0 WHERE id = ?", args: [numberValue(existingSecondary.id)] },
        ] : []),
      ] : []),
      ...(invitation?.statements ?? []),
      invitationRequired
        ? { sql: "UPDATE admin_users SET is_super_admin = 1, sa_slot = 'secondary', is_active = 0, force_password_change = 1, invitation_status = 'pending' WHERE id = ? AND sa_slot = 'none'", args: [candidateId] }
        : { sql: "UPDATE admin_users SET is_super_admin = 1, sa_slot = 'secondary' WHERE id = ? AND sa_slot = 'none'", args: [candidateId] },
      ...decision.sessionUserIdsToEnd.map((userId) => ({ sql: "UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE user_id = ? AND ended_at IS NULL", args: [userId] })),
    ];
    const outbox = [
      ...(invitation ? [invitation.outbox] : await accessMail(candidate, "secondary", [stringValue(candidate.username)], "Your GNSRL Admin access level has changed.", summary, "Active")),
      ...await accessMail(context.row, "primary", [context.user.username], "A protected Super Admin access change was completed.", summary, "Active"),
      ...(existingSecondary ? await accessMail(existingSecondary, "none", [stringValue(existingSecondary.username)], "Your Super Admin position has been revoked; ordinary roles remain unchanged.", summary, "Super Admin access revoked") : []),
    ];
    try {
      await executeAuditedMutation({
        statements, user: context.user, request, outbox,
        audit: { action: existingSecondary ? "Replaced Second SA" : "Appointed Second SA", area: "Access", summary: `${context.user.full_name || context.user.username} ${summary}`, method: "POST", path, targetId: String(candidateId) },
      });
    } catch (error) { transactionConflict(error); }
    return json({
      ...await listView(context),
      appointment: { invitation_required: invitationRequired, ...(invitation?.setupUrl ? { setup_url: invitation.setupUrl } : {}) },
    }, existingSecondary ? 200 : 201);
  }

  if (request.method === "POST" && path === "admin/super-admins/secondary/revoke") {
    const context = await requireSuperAdmin(request);
    const body = await readJson(request);
    const values = await registryRows(); const registry = registryFrom(values);
    const secondary = values.find((row) => stringValue(row.sa_slot) === "secondary");
    if (!secondary) throw new ApiError(409, "The Second Super Admin slot is empty");
    reconfirm(context.row, body.current_password);
    const decision = evaluateSuperAdminMutation({ actorUserId: context.user.id, recentAuthentication: true, registry, mutation: { kind: "revoke", targetUserId: numberValue(secondary.id) } });
    if (!decision.allowed) throw new ApiError(403, decision.message);
    const summary = `${displayName(secondary)} was removed from the Second Super Admin position; ordinary roles remain unchanged.`;
    await executeAuditedMutation({
      statements: [
        { sql: "UPDATE admin_users SET is_super_admin = 0, sa_slot = 'none' WHERE id = ? AND sa_slot = 'secondary'", args: [numberValue(secondary.id)] },
        ...(stringValue(secondary.invitation_status) === "pending" ? [
          { sql: "UPDATE admin_invitations SET status = 'revoked' WHERE user_id = ? AND status = 'pending'", args: [numberValue(secondary.id)] },
          { sql: "UPDATE admin_users SET invitation_status = 'revoked', force_password_change = 0 WHERE id = ?", args: [numberValue(secondary.id)] },
        ] : []),
        { sql: "UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE user_id = ? AND ended_at IS NULL", args: [numberValue(secondary.id)] },
      ],
      user: context.user, request,
      audit: { action: "Revoked Second SA", area: "Access", summary: `${context.user.full_name || context.user.username} revoked Second Super Admin access for ${displayName(secondary)}.`, method: "POST", path, targetId: String(secondary.id) },
      outbox: [
        ...await accessMail(secondary, "none", [stringValue(secondary.username)], "Your Super Admin position has been revoked; ordinary roles remain unchanged.", summary, "Super Admin access revoked"),
        ...await accessMail(context.row, "primary", [context.user.username], "A protected Super Admin access change was completed.", summary, "Active"),
      ],
    });
    return json(await listView(context));
  }

  if (request.method === "PUT" && path === "admin/super-admins/primary-email") {
    const context = await requireSuperAdmin(request);
    if (context.slot !== "primary") throw new ApiError(403, "Only the Primary Super Admin can change the protected Primary E-mail");
    const body = await readJson(request); reconfirm(context.row, body.current_password);
    const newEmail = emailValue(body.new_email);
    const duplicate = await firstRow("SELECT id FROM admin_users WHERE id != ? AND (LOWER(username) = ? OR LOWER(secondary_email) = ?)", [context.user.id, newEmail, newEmail]);
    const identity = validateLoginIdentity(context.user.id, [
      { email: stringValue(context.row.username), kind: "primary", verified: Boolean(numberValue(context.row.primary_email_verified)) },
      ...stringValue(context.row.secondary_email) ? [{ email: stringValue(context.row.secondary_email), kind: "secondary" as const, verified: true }] : [],
    ]);
    if (!identity.valid) throw new ApiError(409, identity.issues.map((issue) => issue.message).join("; "));
    const retainPrevious = body.retain_previous_as_secondary !== false;
    const existingSecondary = identity.identity.secondaryEmail;
    if (retainPrevious && existingSecondary && existingSecondary !== newEmail && body.replace_existing_secondary !== true) {
      throw new ApiError(409, "Keeping the previous Primary E-mail will replace the existing Secondary E-mail. Confirm that replacement to continue.");
    }
    const changed = changePrimaryLoginEmail({ identity: identity.identity, newEmail, newEmailVerified: true, globallyUnique: !duplicate, retainPreviousPrimaryAsSecondary: retainPrevious });
    if (!changed.allowed) throw new ApiError(changed.code === "EMAIL_NOT_UNIQUE" ? 409 : 422, changed.message);
    const oldPrimary = stringValue(context.row.username); const updatedRow = { ...context.row, username: changed.identity.primaryEmail, secondary_email: changed.identity.secondaryEmail ?? "" } as Row;
    try {
      await executeAuditedMutation({
        statements: [
          { sql: "UPDATE admin_users SET username = ?, secondary_email = ?, primary_email_verified = 1 WHERE id = ? AND sa_slot = 'primary'", args: [changed.identity.primaryEmail, changed.identity.secondaryEmail ?? "", context.user.id] },
          { sql: "UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE user_id = ? AND ended_at IS NULL", args: [context.user.id] },
        ],
        user: context.user, request,
        audit: { action: "Changed Primary SA E-mail", area: "Access", summary: `${context.user.full_name || oldPrimary} changed the protected Primary Super Admin login E-mail; all sessions were ended.`, method: "PUT", path, targetId: String(context.user.id) },
        outbox: await accessMail(updatedRow, "primary", [oldPrimary, changed.identity.primaryEmail], "Your protected Primary Super Admin login identity changed.", "Primary E-mail changed and all active sessions ended.", "Active — sign in again"),
      });
    } catch (error) { transactionConflict(error); }
    return json({ status: "updated", sa_slot: "primary", primary_email: changed.identity.primaryEmail, secondary_email: changed.identity.secondaryEmail, session_terminated: true });
  }

  if (request.method === "PUT" && path === "admin/super-admins/secondary-email") {
    const context = await requireSuperAdmin(request);
    if (context.slot !== "primary") throw new ApiError(403, "Only the Primary Super Admin can manage the protected Secondary E-mail");
    const body = await readJson(request); reconfirm(context.row, body.current_password);
    const newEmail = emailValue(body.new_email);
    const duplicate = await firstRow("SELECT id FROM admin_users WHERE id != ? AND (LOWER(username) = ? OR LOWER(secondary_email) = ?)", [context.user.id, newEmail, newEmail]);
    const identity = validateLoginIdentity(context.user.id, [
      { email: stringValue(context.row.username), kind: "primary", verified: Boolean(numberValue(context.row.primary_email_verified)) },
      ...stringValue(context.row.secondary_email) ? [{ email: stringValue(context.row.secondary_email), kind: "secondary" as const, verified: true }] : [],
    ]);
    if (!identity.valid) throw new ApiError(409, identity.issues.map((issue) => issue.message).join("; "));
    const changed = setSecondaryLoginEmail({ identity: identity.identity, newEmail, newEmailVerified: true, globallyUnique: !duplicate });
    if (!changed.allowed) throw new ApiError(changed.code === "EMAIL_NOT_UNIQUE" ? 409 : 422, changed.message);
    const updatedRow = { ...context.row, secondary_email: changed.identity.secondaryEmail ?? "" } as Row;
    try {
      await executeAuditedMutation({
        statements: [{ sql: "UPDATE admin_users SET secondary_email = ? WHERE id = ? AND sa_slot = 'primary'", args: [changed.identity.secondaryEmail ?? "", context.user.id] }],
        user: context.user, request,
        audit: { action: "Changed Primary SA Secondary E-mail", area: "Access", summary: `${context.user.full_name || context.user.username} added or changed the protected Secondary login E-mail.`, method: "PUT", path, targetId: String(context.user.id) },
        outbox: await accessMail(updatedRow, "primary", [context.user.username, newEmail], "Your protected Primary Super Admin login identity changed.", "A Secondary login E-mail was added or changed; the Primary E-mail remains the communication destination.", "Active"),
      });
    } catch (error) { transactionConflict(error); }
    return json({ status: "updated", sa_slot: "primary", primary_email: context.user.username, secondary_email: changed.identity.secondaryEmail, session_terminated: false });
  }

  if (request.method === "PUT" && path === "admin/super-admins/password") {
    const context = await requireSuperAdmin(request, true); const body = await readJson(request);
    reconfirm(context.row, body.current_password);
    const password = requiredString(body.new_password, "New password", 8, 200);
    if (password !== requiredString(body.confirm_password, "Password confirmation", 8, 200)) throw new ApiError(422, "Passwords do not match");
    const policy = passwordPolicyError(password); if (policy) throw new ApiError(422, policy);
    if (verifyPassword(password, stringValue(context.row.password_hash))) throw new ApiError(409, "Choose a new password that differs from the current password");
    const eventFingerprint = createHash("sha256")
      .update(`${context.user.id}:${stringValue(context.row.password_hash)}:${password}`)
      .digest("hex");
    await executeAuditedMutation({
      statements: [
        { sql: "UPDATE admin_users SET password_hash = ?, force_password_change = 0 WHERE id = ? AND sa_slot = ?", args: [hashPassword(password), context.user.id, context.slot] },
        { sql: "UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE user_id = ? AND ended_at IS NULL", args: [context.user.id] },
      ],
      user: context.user, request,
      audit: { action: "Changed SA password", area: "Access", summary: `${context.user.full_name || context.user.username} changed their Super Admin password; all sessions were ended.`, method: "PUT", path, targetId: String(context.user.id) },
      outbox: [await passwordChangedMail({
        userId: context.user.id,
        username: context.user.username,
        fullName: context.user.full_name,
        request,
        eventKey: `admin-password-changed:sa:${context.user.id}:${eventFingerprint}`,
      })],
    });
    return json({ status: "updated", sa_slot: context.slot, session_terminated: true });
  }

  return undefined;
};
