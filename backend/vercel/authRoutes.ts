import { execute, executeBatch, firstRow, numberValue, rows, stringValue, withDatabaseTransaction } from "./database";
import { ApiError, emailValue, json, readJson, requiredString } from "./http";
import {
  assertSecurityReady,
  authorize,
  createToken,
  verifyPassword,
} from "./security";
import { userView } from "./serializers";
import { randomBytes } from "node:crypto";
import { recordAudit } from "./auditLog";
import { decideLoginSession } from "@gnsrl/access-control";

const credentials = async (request: Request) => {
  const body = await readJson(request);
  const username = emailValue(body.username);
  const password = requiredString(body.password, "Password", 8, 200);
  return { username, password, terminateExisting: body.terminate_existing === true };
};

const startSession = async (userId: number, sessionIdsToEnd: readonly string[]) => {
  const sessionId = randomBytes(32).toString("base64url");
  await executeBatch([
    ...sessionIdsToEnd.map((id) => ({
      sql: "UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE id = ? AND ended_at IS NULL",
      args: [id],
    })),
    { sql: "INSERT INTO admin_sessions(id, user_id) VALUES (?, ?)", args: [sessionId, userId] },
  ]);
  return createToken(userId, sessionId);
};

const recordAuthentication = async (
  user: { id: number; username: string; full_name: string },
  action: "Signed in" | "Signed out" | "Sign-in failed",
  bestEffort = false,
) => {
  const record = async () => {
    const name = user.full_name.trim() || user.username;
    await recordAudit(user, {
      action,
      area: "Authentication",
      summary: action === "Sign-in failed" ? `A failed sign-in was attempted for ${user.username}.` : `${name} ${action.toLowerCase()} to the Admin Panel.`,
      method: "POST",
      path: action === "Signed out" ? "auth/logout" : "auth/login",
      statusCode: action === "Sign-in failed" ? 401 : 200,
    });
  };
  if (!bestEffort) return record();
  try {
    await record();
  } catch (error) {
    console.error("GNSRL failed-authentication Audit recording failed", error);
  }
};

export const handleAuthRoutes = async (request: Request, path: string) => {
  if (request.method === "POST" && path === "auth/login") {
    assertSecurityReady();
    const { username, password, terminateExisting } = await credentials(request);
    const user = await firstRow(
      `SELECT * FROM admin_users
       WHERE (LOWER(username) = LOWER(?) OR LOWER(secondary_email) = LOWER(?))
         AND is_active = 1 AND invitation_status = 'active'
         AND (force_password_change = 0 OR (is_super_admin = 1 AND sa_slot = 'primary'))
         AND (
           is_super_admin = 1 OR (
             EXISTS (
               SELECT 1 FROM user_roles JOIN roles ON roles.id = user_roles.role_id
               WHERE user_roles.user_id = admin_users.id AND roles.is_deleted = 0
             )
             AND EXISTS (
               SELECT 1 FROM members
               WHERE LOWER(members.email) = LOWER(admin_users.username)
                 AND members.is_active = 1 AND members.is_deleted = 0
                 AND date(members.end_date) >= date('now')
             )
           )
         )`,
      [username, username],
    );
    if (!user || !verifyPassword(password, stringValue(user.password_hash))) {
      await recordAuthentication({ id: user ? numberValue(user.id) : 0, username, full_name: user ? stringValue(user.full_name) : "" }, "Sign-in failed", true);
      throw new ApiError(401, "Invalid credentials");
    }
    return withDatabaseTransaction(async () => {
      const openSessions = await rows("SELECT * FROM admin_sessions WHERE user_id = ? AND ended_at IS NULL", [numberValue(user.id)]);
      const decision = decideLoginSession({
        credentialsValid: true,
        terminateExistingConfirmed: terminateExisting,
        now: new Date(),
        sessions: openSessions.map((session) => ({
          id: stringValue(session.id), userId: numberValue(session.user_id),
          createdAt: `${stringValue(session.created_at).replace(" ", "T")}Z`,
          lastSeenAt: `${stringValue(session.last_seen_at).replace(" ", "T")}Z`, endedAt: null,
        })),
      });
      if (decision.outcome === "active_session_conflict") {
        if (decision.sessionIdsToEnd.length) {
          await executeBatch(decision.sessionIdsToEnd.map((id) => ({ sql: "UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE id = ?", args: [id] })));
        }
        throw new ApiError(409, `${decision.title}. ${decision.message} Choose “Terminate existing session” to continue here.`);
      }
      const actor = { id: numberValue(user.id), username: stringValue(user.username), full_name: stringValue(user.full_name) };
      const token = await startSession(actor.id, decision.sessionIdsToEnd);
      await recordAuthentication(actor, "Signed in");
      return json({ token });
    });
  }

  if (request.method === "POST" && path === "auth/logout") {
    return withDatabaseTransaction(async () => {
      const user = await authorize(request, undefined, { allowForcedPasswordChange: true });
      await execute("UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE id = ?", [user.session_id]);
      await recordAuthentication(user, "Signed out");
      return json({ status: "logged_out" });
    });
  }

  if (request.method === "GET" && path === "admin/me") {
    const authorized = await authorize(request, undefined, { allowForcedPasswordChange: true });
    const user = await firstRow("SELECT * FROM admin_users WHERE id = ?", [authorized.id]);
    if (!user) throw new ApiError(404, "Administrator not found");
    return json(await userView(user));
  }

  return undefined;
};
