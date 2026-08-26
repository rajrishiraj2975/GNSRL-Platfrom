import { createHash, randomBytes, randomUUID } from "node:crypto";
import { isPermissionCode, permissionDefinition } from "@gnsrl/access-control";
import { firstRow, numberValue, rows, stringValue } from "../../database";
import { ApiError } from "../../http";
import type { AuthorizedUser } from "../../security";
import { executeAuditedMutation, type OutboxEvent } from "../../transactionalEvents";
import {
  decideAdminRoleAssignment,
  invitationExpiryHours,
  passwordSetupRules,
  type AdminRoleAssignmentAction,
} from "./adminOnboardingPolicy";

type AdminRole = {
  id: number;
  name: string;
  permissions: readonly string[];
  approvalScopes: readonly string[];
};

export interface AssignAdminRolesInput {
  readonly request: Request;
  readonly actor: AuthorizedUser;
  readonly targetUserId: number;
  readonly roleIds: readonly number[];
  readonly resendInvitation?: boolean;
  readonly now?: Date;
  readonly tokenFactory?: () => string;
  readonly publicSiteUrl?: string;
}

export interface AdminRoleAssignmentResult {
  readonly action: AdminRoleAssignmentAction;
  readonly targetUserId: number;
  readonly roleIds: readonly number[];
  readonly invitationExpiresAt?: string;
  /** Available only for localhost review; production links are delivered only through the outbox. */
  readonly setupUrl?: string;
}

const parseList = (value: unknown) => {
  try {
    const parsed = JSON.parse(String(value ?? "[]"));
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
};

const roleFromRow = (row: Record<string, unknown>): AdminRole => ({
  id: numberValue(row.id as never),
  name: stringValue(row.name as never),
  permissions: parseList(row.permissions_json),
  approvalScopes: parseList(row.approval_scopes_json),
});

const roleSummary = (roles: readonly AdminRole[]) => {
  const roleNames = roles.map((role) => role.name);
  const permissionCodes = [...new Set(roles.flatMap((role) => role.permissions))];
  const permissionLabels = permissionCodes.map((code) => (
    isPermissionCode(code) ? permissionDefinition(code).label : code
  ));
  const approvalScopes = [...new Set(roles.flatMap((role) => role.approvalScopes))];
  return {
    roleNames: roleNames.join(", ") || "None",
    permissionList: permissionLabels.join(", ") || "None",
    approvalScopeList: approvalScopes.join(", ") || "None",
  };
};

const normalizedRoleIds = (values: readonly number[]) => {
  if (!values.every((id) => Number.isInteger(id) && id > 0)) {
    throw new ApiError(422, "Role IDs are invalid");
  }
  return [...new Set(values)].sort((left, right) => left - right);
};

const expiryDate = (now: Date, hours: number) => new Date(now.valueOf() + hours * 60 * 60 * 1_000);
const invitationHash = (token: string) => createHash("sha256").update(token).digest("hex");

const emailEvent = (
  messageType: "admin_access_invitation" | "admin_role_access_confirmation",
  userId: number,
  recipient: string,
  values: Record<string, string>,
  eventKey: string,
): OutboxEvent => ({
  eventType: "email.workflow",
  aggregateType: "admin_user",
  aggregateId: userId,
  eventKey,
  payload: { messageType, recipient, values },
});

const confirmationValues = ({
  target,
  roles,
  changedAt,
  supportEmail,
  publicSiteUrl,
  action,
}: {
  target: Record<string, unknown>;
  roles: readonly AdminRole[];
  changedAt: string;
  supportEmail: string;
  publicSiteUrl: string;
  action: "access_changed" | "access_revoked";
}) => {
  const summary = roleSummary(roles);
  const active = action === "access_changed";
  return {
    full_name: stringValue(target.full_name as never) || stringValue(target.username as never),
    admin_level: numberValue(target.is_super_admin as never) ? "Super Admin" : "Admin",
    role_names: summary.roleNames,
    permission_list: summary.permissionList,
    approval_scope_list: summary.approvalScopeList,
    access_status: active ? "Active" : "Revoked",
    access_effective_at: changedAt,
    access_change_summary: active
      ? `Admin roles updated to: ${summary.roleNames}.`
      : "All Admin roles were removed and every active session was terminated.",
    access_intro: active
      ? "Your GNSRL Admin role or access has changed."
      : "Your GNSRL Admin access has been removed.",
    login_email_guidance: `Use your verified Primary login E-mail: ${stringValue(target.username as never)}.`,
    admin_login_url: `${publicSiteUrl}/admin`,
    support_email: supportEmail,
  };
};

export const assignAdminRolesWithOnboarding = async (
  input: AssignAdminRolesInput,
): Promise<AdminRoleAssignmentResult> => {
  const target = await firstRow(
    `SELECT users.*, members.membership_id, members.is_active AS member_is_active,
      members.is_deleted AS member_is_deleted, members.end_date AS membership_end_date
     FROM admin_users AS users
     LEFT JOIN members ON LOWER(members.email) = LOWER(users.username)
     WHERE users.id = ?`,
    [input.targetUserId],
  );
  if (!target) throw new ApiError(404, "Administrator not found");

  const roleIds = normalizedRoleIds(input.roleIds);
  const roleRows = roleIds.length
    ? await rows(
        `SELECT * FROM roles WHERE id IN (${roleIds.map(() => "?").join(", ")}) AND is_deleted = 0 ORDER BY name`,
        roleIds,
      )
    : [];
  if (roleRows.length !== roleIds.length) throw new ApiError(422, "One or more roles do not exist");
  const nextRoles = roleRows.map((row) => roleFromRow(row as Record<string, unknown>));
  const currentRoleRows = await rows(
    "SELECT roles.* FROM roles JOIN user_roles ON roles.id = user_roles.role_id WHERE user_roles.user_id = ? AND roles.is_deleted = 0",
    [input.targetUserId],
  );
  const currentRoles = currentRoleRows.map((row) => roleFromRow(row as Record<string, unknown>));
  const action = decideAdminRoleAssignment({
    currentRoleIds: currentRoles.map((role) => role.id),
    nextRoleIds: roleIds,
    isActive: Boolean(numberValue(target.is_active)),
    forcePasswordChange: Boolean(numberValue(target.force_password_change)),
    invitationStatus: ["pending", "active", "revoked"].includes(stringValue(target.invitation_status))
      ? stringValue(target.invitation_status) as "pending" | "active" | "revoked"
      : "active",
    resendInvitation: input.resendInvitation,
  });
  if (action === "unchanged") return { action, targetUserId: input.targetUserId, roleIds };

  const now = input.now ?? new Date();
  if (roleIds.length && (
    !numberValue(target.member_is_active)
    || numberValue(target.member_is_deleted)
    || !stringValue(target.membership_id)
    || stringValue(target.membership_end_date) < now.toISOString().slice(0, 10)
  )) throw new ApiError(409, "Admin roles require an approved active GNSRL membership");
  if (action === "access_revoked" && numberValue(target.is_super_admin)) {
    throw new ApiError(409, "Super Admin access must be changed through the protected Super Admin process");
  }

  const changedAt = now.toISOString();
  const baseUrl = (input.publicSiteUrl ?? process.env.PUBLIC_SITE_URL ?? "http://127.0.0.1:3001").replace(/\/$/, "");
  const settings = await firstRow("SELECT * FROM system_email_settings WHERE id = 1");
  const supportEmail = stringValue(settings?.reply_to_email)
    || stringValue(settings?.sender_email)
    || stringValue(target.username);
  const roleStatements = [
    { sql: "DELETE FROM user_roles WHERE user_id = ?", args: [input.targetUserId] },
    ...roleIds.map((roleId) => ({
      sql: "INSERT INTO user_roles(user_id, role_id) VALUES (?, ?)",
      args: [input.targetUserId, roleId],
    })),
  ];
  const audit = {
    action: action === "access_revoked" ? "Revoked Admin access" : action === "access_changed" ? "Changed Admin roles" : "Invited Admin",
    area: "Access",
    summary: action === "access_revoked"
      ? `${input.actor.full_name || input.actor.username} removed all Admin roles from ${stringValue(target.full_name)}.`
      : `${input.actor.full_name || input.actor.username} assigned ${roleSummary(nextRoles).roleNames} to ${stringValue(target.full_name)}.`,
    method: "PUT",
    path: `admin/users/${input.targetUserId}/roles`,
    targetId: String(input.targetUserId),
  };

  if (action === "invitation_required") {
    const rawToken = input.tokenFactory?.() ?? randomBytes(32).toString("base64url");
    if (rawToken.length < 20) throw new Error("Admin invitation tokens must contain at least 20 characters");
    const tokenHash = invitationHash(rawToken);
    const expiresAt = expiryDate(now, invitationExpiryHours(process.env.ADMIN_INVITATION_HOURS)).toISOString();
    const setupUrl = `${baseUrl}/admin?setup_token=${encodeURIComponent(rawToken)}`;
    const summary = roleSummary(nextRoles);
    await executeAuditedMutation({
      request: input.request,
      user: input.actor,
      statements: [
        ...roleStatements,
        { sql: "UPDATE admin_invitations SET status = 'revoked' WHERE user_id = ? AND status = 'pending'", args: [input.targetUserId] },
        {
          sql: "INSERT INTO admin_invitations(user_id, token_hash, expires_at, created_by) VALUES (?, ?, ?, ?)",
          args: [input.targetUserId, tokenHash, expiresAt, input.actor.id],
        },
        {
          sql: "UPDATE admin_users SET is_active = 0, force_password_change = 1, invitation_status = 'pending' WHERE id = ?",
          args: [input.targetUserId],
        },
        { sql: "UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE user_id = ? AND ended_at IS NULL", args: [input.targetUserId] },
      ],
      audit,
      outbox: [emailEvent(
        "admin_access_invitation",
        input.targetUserId,
        stringValue(target.username),
        {
          full_name: stringValue(target.full_name) || stringValue(target.username),
          registration_email: stringValue(target.username),
          membership_id: stringValue(target.membership_id),
          role_names: summary.roleNames,
          assigned_by_name: input.actor.full_name || input.actor.username,
          password_setup_url: setupUrl,
          setup_link_expiry: expiresAt,
          password_rules: passwordSetupRules,
          support_email: supportEmail,
        },
        `admin-access-invitation:${input.targetUserId}:${tokenHash}`,
      )],
    });
    const isLocalReview = /localhost|127\.0\.0\.1/.test(baseUrl);
    return {
      action,
      targetUserId: input.targetUserId,
      roleIds,
      invitationExpiresAt: expiresAt,
      ...(isLocalReview ? { setupUrl } : {}),
    };
  }

  const values = confirmationValues({ target: target as Record<string, unknown>, roles: nextRoles, changedAt, supportEmail, publicSiteUrl: baseUrl, action });
  const statements = action === "access_revoked"
    ? [
        ...roleStatements,
        { sql: "UPDATE admin_invitations SET status = 'revoked' WHERE user_id = ? AND status = 'pending'", args: [input.targetUserId] },
        { sql: "UPDATE admin_users SET is_active = 0, force_password_change = 0, invitation_status = 'revoked' WHERE id = ?", args: [input.targetUserId] },
        { sql: "UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE user_id = ? AND ended_at IS NULL", args: [input.targetUserId] },
      ]
    : roleStatements;
  await executeAuditedMutation({
    request: input.request,
    user: input.actor,
    statements,
    audit,
    outbox: [emailEvent(
      "admin_role_access_confirmation",
      input.targetUserId,
      stringValue(target.username),
      values,
      `admin-access-change:${input.targetUserId}:${changedAt}:${randomUUID()}`,
    )],
  });
  return { action, targetUserId: input.targetUserId, roleIds };
};
