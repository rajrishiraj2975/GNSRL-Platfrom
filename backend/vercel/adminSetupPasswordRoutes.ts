import { createHash, randomBytes } from "node:crypto";
import { executeBatch, firstRow, numberValue, rows, stringValue } from "./database";
import { ApiError, json, readJson, requiredString } from "./http";
import { hashPassword, passwordPolicyError } from "./security";
import { passwordSetupRules } from "./modules/adminAccess/adminOnboardingPolicy";
import { requestTimezone } from "./transactionalEvents";

const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

const acceptanceMarker = (now: Date) => {
  const entropy = randomBytes(4).readUInt32BE(0).toString().padStart(10, "0");
  return now.toISOString().replace(/(\.\d{3})Z$/, `$1${entropy}Z`);
};

const invitationFor = (token: string) => firstRow(
  `SELECT invitations.*, users.username, users.secondary_email, users.full_name,
    users.is_super_admin, users.sa_slot, members.membership_id
   FROM admin_invitations AS invitations
   JOIN admin_users AS users ON users.id = invitations.user_id
   JOIN members ON (LOWER(members.email) = LOWER(users.username)
     OR (TRIM(users.secondary_email) != '' AND LOWER(members.email) = LOWER(users.secondary_email)))
   WHERE invitations.token_hash = ? AND invitations.status = 'pending'
     AND datetime(invitations.expires_at) > CURRENT_TIMESTAMP
     AND members.is_active = 1 AND members.is_deleted = 0
     AND date(members.end_date) >= date('now')
     AND (users.is_super_admin = 1 OR EXISTS (
       SELECT 1 FROM user_roles JOIN roles ON roles.id = user_roles.role_id
       WHERE user_roles.user_id = users.id AND roles.is_deleted = 0
     ))`,
  [tokenHash(token)],
);

const accessSummary = async (userId: number) => {
  const assigned = await rows(
    "SELECT roles.name, roles.permissions_json, roles.approval_scopes_json FROM roles JOIN user_roles ON roles.id = user_roles.role_id WHERE user_roles.user_id = ? AND roles.is_deleted = 0 ORDER BY roles.name",
    [userId],
  );
  const parse = (value: unknown) => {
    try { const parsed = JSON.parse(String(value ?? "[]")); return Array.isArray(parsed) ? parsed.map(String) : []; }
    catch { return []; }
  };
  return {
    roleNames: assigned.map((role) => stringValue(role.name)).join(", "),
    permissions: [...new Set(assigned.flatMap((role) => parse(role.permissions_json)))].join(", "),
    approvalScopes: [...new Set(assigned.flatMap((role) => parse(role.approval_scopes_json)))].join(", "),
  };
};

const conditionalAuditStatement = ({
  invitationId,
  marker,
  userId,
  fullName,
  username,
  eventKey,
  timezone,
}: {
  invitationId: number;
  marker: string;
  userId: number;
  fullName: string;
  username: string;
  eventKey: string;
  timezone: string;
}) => ({
  sql: `INSERT INTO admin_audit_logs(
    actor_user_id, actor_name, actor_email, action, area, summary,
    http_method, request_path, target_id, status_code, actor_timezone, event_key
  ) SELECT ?, ?, ?, 'Activated Admin access', 'Access', ?, 'POST',
    'auth/setup-password', ?, 200, ?, ?
  WHERE EXISTS (SELECT 1 FROM admin_invitations WHERE id = ? AND accepted_at = ?)
    AND NOT EXISTS (SELECT 1 FROM admin_audit_logs WHERE event_key = ?)`,
  args: [
    userId,
    fullName || username,
    username,
    `${fullName || username} created a password and activated approved Admin access.`,
    String(userId),
    timezone,
    eventKey,
    invitationId,
    marker,
    eventKey,
  ],
});

export const handleAdminSetupPasswordRoutes = async (request: Request, path: string) => {
  if (path !== "auth/setup-password" && path !== "auth/admin-setup-password") return undefined;

  if (request.method === "GET") {
    const token = requiredString(new URL(request.url).searchParams.get("token"), "Setup token", 20, 500);
    const invitation = await invitationFor(token);
    if (!invitation) throw new ApiError(410, "This Admin setup link is invalid, expired or no longer eligible");
    return json({
      status: "valid",
      full_name: stringValue(invitation.full_name),
      registration_email: stringValue(invitation.username),
      membership_id: stringValue(invitation.membership_id),
      expires_at: stringValue(invitation.expires_at),
      password_rules: passwordSetupRules,
    });
  }

  if (request.method !== "POST") return undefined;
  const body = await readJson(request);
  const token = requiredString(body.token, "Setup token", 20, 500);
  const password = requiredString(body.password, "Password", 8, 200);
  const confirmation = requiredString(body.confirmation, "Password confirmation", 8, 200);
  if (password !== confirmation) throw new ApiError(422, "Passwords do not match");
  const policyError = passwordPolicyError(password);
  if (policyError) throw new ApiError(422, policyError);

  const invitation = await invitationFor(token);
  if (!invitation) throw new ApiError(410, "This Admin setup link is invalid, expired or no longer eligible");
  const userId = numberValue(invitation.user_id);
  const invitationId = numberValue(invitation.id);
  const marker = acceptanceMarker(new Date());
  const effectiveAt = new Date().toISOString();
  const eventKey = `admin-access-activated:${invitationId}`;
  const assigned = await accessSummary(userId);
  const settings = await firstRow("SELECT * FROM system_email_settings WHERE id = 1");
  const baseUrl = (process.env.PUBLIC_SITE_URL || new URL(request.url).origin).replace(/\/$/, "");
  const fullName = stringValue(invitation.full_name) || stringValue(invitation.username);
  const username = stringValue(invitation.username);
  const secondaryEmail = stringValue(invitation.secondary_email);
  const isSuperAdmin = Boolean(numberValue(invitation.is_super_admin));
  const saSlot = stringValue(invitation.sa_slot);
  const loginEmails = [username, secondaryEmail].filter(Boolean);
  const values = {
    full_name: fullName,
    admin_level: saSlot === "primary" ? "Primary Super Admin" : saSlot === "secondary" ? "Second Super Admin" : "Admin",
    role_names: assigned.roleNames || (isSuperAdmin ? "No ordinary roles assigned" : "None"),
    permission_list: isSuperAdmin ? "Complete Super Admin operational access" : assigned.permissions || "None",
    approval_scope_list: isSuperAdmin ? "All Super Admin approval areas" : assigned.approvalScopes || "None",
    access_status: "Active",
    access_effective_at: effectiveAt,
    access_change_summary: isSuperAdmin
      ? `${saSlot === "secondary" ? "Second" : "Primary"} Super Admin access activated.`
      : `Initial Admin access activated with role(s): ${assigned.roleNames}.`,
    access_intro: "Your Admin password was created successfully and your approved access is now active.",
    login_email_guidance: `Sign in using ${loginEmails.join(" or ")}. Only one Admin session can be active.`,
    admin_login_url: `${baseUrl}/admin`,
    support_email: stringValue(settings?.reply_to_email) || stringValue(settings?.sender_email) || username,
  };
  const results = await executeBatch([
    {
      sql: `UPDATE admin_invitations SET status = 'accepted', accepted_at = ?
        WHERE id = ? AND token_hash = ? AND status = 'pending'
          AND datetime(expires_at) > CURRENT_TIMESTAMP
          AND (EXISTS (SELECT 1 FROM admin_users WHERE id = ? AND is_super_admin = 1)
            OR EXISTS (SELECT 1 FROM user_roles WHERE user_id = ?))
          AND EXISTS (
            SELECT 1 FROM admin_users AS users JOIN members ON (
              LOWER(members.email) = LOWER(users.username)
              OR (TRIM(users.secondary_email) != '' AND LOWER(members.email) = LOWER(users.secondary_email))
            )
            WHERE users.id = ? AND members.is_active = 1 AND members.is_deleted = 0
              AND date(members.end_date) >= date('now')
          )` ,
      args: [marker, invitationId, tokenHash(token), userId, userId, userId],
    },
    {
      sql: `UPDATE admin_users SET password_hash = ?, is_active = 1,
        force_password_change = 0, invitation_status = 'active'
        WHERE id = ? AND EXISTS (
          SELECT 1 FROM admin_invitations WHERE id = ? AND accepted_at = ?
        )`,
      args: [hashPassword(password), userId, invitationId, marker],
    },
    {
      sql: `UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP
        WHERE user_id = ? AND ended_at IS NULL
          AND EXISTS (SELECT 1 FROM admin_invitations WHERE id = ? AND accepted_at = ?)`,
      args: [userId, invitationId, marker],
    },
    conditionalAuditStatement({
      invitationId,
      marker,
      userId,
      fullName,
      username,
      eventKey,
      timezone: requestTimezone(request),
    }),
    {
      sql: `INSERT OR IGNORE INTO outbox_events(
        event_key, event_type, aggregate_type, aggregate_id, payload_json, available_at
      ) SELECT ?, 'email.workflow', 'admin_user', ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM admin_invitations WHERE id = ? AND accepted_at = ?)`,
      args: [
        eventKey,
        String(userId),
        JSON.stringify({ messageType: "admin_role_access_confirmation", recipient: username, values }),
        effectiveAt,
        invitationId,
        marker,
      ],
    },
  ]);
  if (!results[0]?.rowsAffected) {
    throw new ApiError(410, "This Admin setup link has already been used or is no longer valid");
  }
  return json({ message: "Password created. Your approved Admin access is now active." });
};

export const adminInvitationTokenHash = tokenHash;
