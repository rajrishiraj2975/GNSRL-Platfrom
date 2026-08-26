import {
  createHmac,
  pbkdf2Sync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { booleanFromDb, execute, firstRow, numberValue, rows, stringValue } from "./database";
import { ApiError } from "./http";
import {
  classifyAdminSession,
  terminatedSessionMessage,
  type PermissionCode,
} from "@gnsrl/access-control";

const hashIterations = 600_000;
const passwordPolicyMessage = "Use at least 8 characters, including 1 uppercase letter, 1 special character, and 4 digits.";

export const passwordPolicyError = (password: string) => {
  const digitCount = (password.match(/[0-9]/g) ?? []).length;
  const meetsPolicy = password.length >= 8
    && /[A-Z]/.test(password)
    && /[^\p{L}\p{N}\s]/u.test(password)
    && digitCount >= 4;
  return meetsPolicy ? "" : passwordPolicyMessage;
};

const encode = (value: Buffer | string) => Buffer.from(value)
  .toString("base64url");

const decode = (value: string) => Buffer.from(value, "base64url");

export const hashPassword = (password: string) => {
  const salt = randomBytes(16);
  const digest = pbkdf2Sync(password, salt, hashIterations, 32, "sha256");
  return `pbkdf2_sha256$${hashIterations}$${encode(salt)}$${encode(digest)}`;
};

export const verifyPassword = (password: string, encoded: string) => {
  try {
    const [algorithm, iterations, salt, expected] = encoded.split("$");
    if (algorithm !== "pbkdf2_sha256") return false;
    const digest = pbkdf2Sync(password, decode(salt), Number(iterations), 32, "sha256");
    return timingSafeEqual(digest, decode(expected));
  } catch {
    return false;
  }
};

const tokenSecret = () => {
  const secret = process.env.TOKEN_SECRET;
  if (!secret || secret === "replace-this-with-a-long-random-value") {
    if (process.env.NODE_ENV === "production") {
      throw new ApiError(503, "TOKEN_SECRET is not configured for this deployment");
    }
    return "gnsrl-local-development-secret";
  }
  return secret;
};

export const assertSecurityReady = () => {
  tokenSecret();
};

export const createToken = (userId: number, sessionId: string) => {
  const tokenHours = Math.max(1, Number(process.env.TOKEN_HOURS ?? 12));
  const body = encode(JSON.stringify({
    sub: userId,
    sid: sessionId,
    exp: Math.floor(Date.now() / 1000) + tokenHours * 60 * 60,
  }));
  const signature = createHmac("sha256", tokenSecret()).update(body).digest("base64url");
  return `${body}.${signature}`;
};

const readToken = (token: string) => {
  try {
    const [body, signature] = token.split(".");
    const expected = createHmac("sha256", tokenSecret()).update(body).digest();
    if (!timingSafeEqual(decode(signature), expected)) return undefined;
    const payload = JSON.parse(decode(body).toString("utf8")) as { sub?: number; sid?: string; exp?: number };
    if (!payload.sub || !payload.sid || !payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) return undefined;
    return { userId: payload.sub, sessionId: payload.sid };
  } catch {
    return undefined;
  }
};

export type AuthorizedUser = {
  id: number;
  username: string;
  full_name: string;
  roles: string[];
  permissions: string[];
  approval_scopes: string[];
  session_id: string;
  is_super_admin: boolean;
  is_master_admin: boolean;
};

const permissionDenied = (permissions: readonly PermissionCode[]) => new ApiError(
  403,
  permissions.length === 1
    ? `This administrator does not have the required permission: ${permissions[0]}`
    : `This administrator needs one of these permissions: ${permissions.join(", ")}`,
);

export const requirePermission = (
  user: AuthorizedUser,
  permission: PermissionCode,
): AuthorizedUser => {
  if (!user.is_super_admin && !user.permissions.includes(permission)) {
    throw permissionDenied([permission]);
  }
  return user;
};

export const requireAnyPermission = (
  user: AuthorizedUser,
  permissions: readonly PermissionCode[],
): AuthorizedUser => {
  if (!permissions.length) throw new Error("At least one permission is required");
  if (!user.is_super_admin && !permissions.some((permission) => user.permissions.includes(permission))) {
    throw permissionDenied(permissions);
  }
  return user;
};

export const authorize = async (
  request: Request,
  _legacyAcceptedRoles?: string[],
  options: { allowForcedPasswordChange?: boolean } = {},
): Promise<AuthorizedUser> => {
  const authorization = request.headers.get("authorization") ?? "";
  const identity = readToken(authorization.startsWith("Bearer ") ? authorization.slice(7) : "");
  if (!identity) throw new ApiError(401, "Authentication required");
  const user = await firstRow("SELECT * FROM admin_users WHERE id = ?", [identity.userId]);
  if (!user) throw new ApiError(401, "Administrator access is inactive");
  const isSuperAdmin = booleanFromDb(user.is_super_admin);
  const mayCompleteRequiredPasswordChange = options.allowForcedPasswordChange
    && isSuperAdmin
    && stringValue(user.sa_slot) === "primary";
  if (
    !booleanFromDb(user.is_active)
    || stringValue(user.invitation_status) !== "active"
    || (booleanFromDb(user.force_password_change) && !mayCompleteRequiredPasswordChange)
  ) throw new ApiError(401, "Administrator access is inactive");
  if (!isSuperAdmin && !await firstRow(
    `SELECT id FROM members WHERE LOWER(email) = LOWER(?)
      AND is_active = 1 AND is_deleted = 0 AND date(end_date) >= date('now')`,
    [stringValue(user.username)],
  )) {
    await execute("UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE user_id = ? AND ended_at IS NULL", [identity.userId]);
    throw new ApiError(401, "Administrator access is suspended because the linked membership is not active");
  }
  const session = await firstRow("SELECT * FROM admin_sessions WHERE id = ? AND user_id = ? AND ended_at IS NULL", [identity.sessionId, identity.userId]);
  if (!session) throw new ApiError(401, "This session has ended. Sign in again.");
  const sessionState = classifyAdminSession({
    id: stringValue(session.id), userId: identity.userId,
    createdAt: `${stringValue(session.created_at).replace(" ", "T")}Z`,
    lastSeenAt: `${stringValue(session.last_seen_at).replace(" ", "T")}Z`, endedAt: null,
  }, new Date());
  if (sessionState !== "active") {
    await execute("UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE id = ?", [identity.sessionId]);
    throw new ApiError(401, `${terminatedSessionMessage.title}. ${terminatedSessionMessage.message}`);
  }
  await execute("UPDATE admin_sessions SET last_seen_at = CURRENT_TIMESTAMP WHERE id = ?", [identity.sessionId]);
  const roleRows = await rows(
    "SELECT roles.name, roles.permissions_json, roles.approval_scopes_json FROM roles JOIN user_roles ON roles.id = user_roles.role_id WHERE user_roles.user_id = ? AND roles.is_deleted = 0",
    [identity.userId],
  );
  const roleNames = roleRows.map((role) => stringValue(role.name));
  const permissions = [...new Set(roleRows.flatMap((role) => { try { const value = JSON.parse(stringValue(role.permissions_json)); return Array.isArray(value) ? value.map(String) : []; } catch { return []; } }))];
  const approvalScopes = [...new Set(roleRows.flatMap((role) => { try { const value = JSON.parse(stringValue(role.approval_scopes_json)); return Array.isArray(value) ? value.map(String) : []; } catch { return []; } }))];
  // Retained in the response contract for older Admin clients; it is never an authorization bypass.
  const isMasterAdmin = isSuperAdmin;
  return { id: numberValue(user.id), username: stringValue(user.username), full_name: stringValue(user.full_name), roles: roleNames, permissions, approval_scopes: approvalScopes, session_id: identity.sessionId, is_super_admin: isSuperAdmin, is_master_admin: isMasterAdmin };
};

export const authorizePermission = async (
  request: Request,
  permission: PermissionCode,
  options: { allowForcedPasswordChange?: boolean } = {},
) => requirePermission(await authorize(request, undefined, options), permission);

export const authorizeAnyPermission = async (
  request: Request,
  permissions: readonly PermissionCode[],
  options: { allowForcedPasswordChange?: boolean } = {},
) => requireAnyPermission(await authorize(request, undefined, options), permissions);
