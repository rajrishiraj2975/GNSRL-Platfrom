import { createHash, randomBytes } from "node:crypto";
import { execute, executeBatch, firstRow, numberValue, rows, stringValue } from "./database";
import { ApiError, emailValue, integerValue, json, optionalString, readJson, requiredString } from "./http";
import { authorize, authorizePermission, hashPassword, passwordPolicyError, verifyPassword } from "./security";
import { userView } from "./serializers";
import { auditInsertStatement, outboxInsertStatement, requestTimezone } from "./transactionalEvents";
import type { PermissionCode } from "@gnsrl/access-control";
import { passwordChangedMail } from "./passwordChangedMail";
import { passwordReviewBatch } from "./passwordReviewTransaction";

const resetHash = (token: string) => createHash("sha256").update(token).digest("hex");

const uiSettings = async () => {
  const row = await firstRow("SELECT * FROM admin_ui_settings WHERE id = 1");
  return {
    password_reveal_seconds: numberValue(row?.password_reveal_seconds) || 2,
    density: stringValue(row?.density) || "compact",
    notifications_enabled: row?.notifications_enabled === undefined ? true : Boolean(numberValue(row.notifications_enabled)),
  };
};

export const handleAdminWorkspaceRoutes = async (request: Request, path: string) => {
  if (request.method === "GET" && path === "auth/settings") return json(await uiSettings());

  if (request.method === "POST" && path === "auth/forgot-password") {
    const body = await readJson(request);
    const username = emailValue(body.username);
    const user = await firstRow("SELECT * FROM admin_users WHERE (username = ? OR secondary_email = ?) AND is_active = 1", [username, username]);
    const response: { message: string; reset_url?: string } = { message: "If the account exists, a secure reset link has been sent." };
    if (!user) return json(response);
    const token = randomBytes(32).toString("base64url");
    const publicUrl = process.env.PUBLIC_SITE_URL || new URL(request.url).origin;
    const resetUrl = `${publicUrl.replace(/\/$/, "")}/admin?reset_token=${token}`;
    const actor = { id: numberValue(user.id), username: stringValue(user.username), full_name: stringValue(user.full_name) };
    await executeBatch([
      { sql: "UPDATE password_reset_requests SET status = 'expired' WHERE user_id = ? AND status IN ('requested', 'awaiting_approval')", args: [actor.id] },
      { sql: "INSERT INTO password_reset_requests(user_id, token_hash, expires_at) VALUES (?, ?, datetime('now', '+1 hour'))", args: [actor.id, resetHash(token)] },
      outboxInsertStatement({ eventType: "email.workflow", aggregateType: "password_reset", aggregateId: actor.id, payload: { messageType: "admin_password_reset", recipient: actor.username, values: { full_name: actor.full_name || actor.username, password_reset_url: resetUrl, link_expiry: "60 minutes" } } }),
      auditInsertStatement(actor, {
        action: "Password reset requested",
        area: "Authentication",
        summary: `${actor.full_name || actor.username} requested secure password recovery.`,
        method: "POST",
        path: "auth/forgot-password",
        targetId: String(actor.id),
      }, requestTimezone(request)),
    ]);
    if (/localhost|127\.0\.0\.1/.test(publicUrl)) response.reset_url = resetUrl;
    return json(response);
  }

  if (request.method === "POST" && path === "auth/reset-password") {
    const body = await readJson(request);
    const token = requiredString(body.token, "Reset token", 20, 500);
    const password = requiredString(body.password, "Password", 8, 200);
    const policyError = passwordPolicyError(password);
    if (policyError) throw new ApiError(422, policyError);
    const row = await firstRow("SELECT r.*, u.username, u.full_name FROM password_reset_requests r JOIN admin_users u ON u.id = r.user_id WHERE r.token_hash = ? AND r.status = 'requested' AND datetime(r.expires_at) > CURRENT_TIMESTAMP AND u.is_active = 1", [resetHash(token)]);
    if (!row) throw new ApiError(410, "This password reset link is invalid or expired");
    const resetId = numberValue(row.id);
    const userId = numberValue(row.user_id);
    const marker = `accepted:${randomBytes(16).toString("hex")}`;
    const eventKey = `password-reset-completed:${resetId}`;
    const changedAt = new Date().toISOString();
    const changedMail = await passwordChangedMail({
      userId,
      username: stringValue(row.username),
      fullName: stringValue(row.full_name),
      request,
      eventKey,
      changedAt,
    });
    const results = await executeBatch([
      {
        sql: `UPDATE password_reset_requests SET proposed_password_hash = ?, status = 'completed', reset_at = CURRENT_TIMESTAMP
          WHERE id = ? AND token_hash = ? AND status = 'requested'
            AND datetime(expires_at) > CURRENT_TIMESTAMP
            AND EXISTS (SELECT 1 FROM admin_users WHERE id = ? AND is_active = 1)`,
        args: [marker, resetId, resetHash(token), userId],
      },
      {
        sql: `UPDATE admin_users SET password_hash = ?, force_password_change = 0 WHERE id = ?
          AND EXISTS (SELECT 1 FROM password_reset_requests WHERE id = ? AND proposed_password_hash = ?)`,
        args: [hashPassword(password), userId, resetId, marker],
      },
      {
        sql: `UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE user_id = ? AND ended_at IS NULL
          AND EXISTS (SELECT 1 FROM password_reset_requests WHERE id = ? AND proposed_password_hash = ?)`,
        args: [userId, resetId, marker],
      },
      {
        sql: `INSERT INTO admin_audit_logs(
          actor_user_id, actor_name, actor_email, action, area, summary,
          http_method, request_path, target_id, status_code, actor_timezone, event_key
        ) SELECT ?, ?, ?, 'Reset password', 'Authentication', ?, 'POST',
          'auth/reset-password', ?, 200, ?, ?
        WHERE EXISTS (SELECT 1 FROM password_reset_requests WHERE id = ? AND proposed_password_hash = ?)
          AND NOT EXISTS (SELECT 1 FROM admin_audit_logs WHERE event_key = ?)`,
        args: [
          userId,
          stringValue(row.full_name) || stringValue(row.username),
          stringValue(row.username),
          `${stringValue(row.full_name) || stringValue(row.username)} completed secure password recovery; all active sessions were ended.`,
          String(userId),
          requestTimezone(request),
          eventKey,
          resetId,
          marker,
          eventKey,
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO outbox_events(
          event_key, event_type, aggregate_type, aggregate_id, payload_json, available_at
        ) SELECT ?, ?, ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM password_reset_requests WHERE id = ? AND proposed_password_hash = ?)`,
        args: [
          changedMail.eventKey!,
          changedMail.eventType,
          changedMail.aggregateType,
          String(changedMail.aggregateId),
          JSON.stringify(changedMail.payload),
          changedAt,
          resetId,
          marker,
        ],
      },
    ]);
    if (!results[0]?.rowsAffected) throw new ApiError(410, "This password reset link has already been used or is no longer valid");
    return json({ message: "Password reset successfully. You can now log in." });
  }

  if (request.method === "GET" && path === "admin/ui-settings") {
    await authorize(request);
    return json(await uiSettings());
  }

  if (request.method === "GET" && path === "admin/profile") {
    const current = await authorize(request);
    return json(await userView((await firstRow("SELECT * FROM admin_users WHERE id = ?", [current.id]))!));
  }

  if (request.method === "PUT" && path === "admin/profile") {
    const current = await authorize(request);
    const body = await readJson(request);
    const fullName = requiredString(body.full_name, "Full name", 2, 180);
    const mobile = optionalString(body.mobile, 80);
    if (body.secondary_email !== undefined || body.email !== undefined) {
      throw new ApiError(403, current.is_super_admin
        ? "Use Protected Access > Super Admins to change a Super Admin login E-mail"
        : "Registration E-mail changes are completed by a Super Admin from the Members editor");
    }
    await execute("UPDATE admin_users SET full_name = ?, mobile = ? WHERE id = ?", [fullName, mobile, current.id]);
    return json(await userView((await firstRow("SELECT * FROM admin_users WHERE id = ?", [current.id]))!));
  }

  if (request.method === "POST" && path === "admin/profile/change-request") {
    const current = await authorize(request);
    const body = await readJson(request);
    const changeType = requiredString(body.change_type, "Change type", 2, 32);
    if (["email", "secondary_email"].includes(changeType)) {
      throw new ApiError(403, current.is_super_admin
        ? "Use Protected Access > Super Admins to change a Super Admin login E-mail"
        : "Registration E-mail changes are completed by a Super Admin from the Members editor");
    }
    if (!["display_name", "password"].includes(changeType)) throw new ApiError(422, "Unsupported account change");
    if (changeType === "password" && current.is_super_admin) {
      throw new ApiError(403, "Use Protected Access > Super Admins to change a Super Admin password");
    }
    let value = optionalString(body.value, 240).trim();
    let secretHash = "";
    if (changeType === "display_name") {
      if (value.length < 2) throw new ApiError(422, "Display name must contain at least two characters");
    } else {
      const user = await firstRow("SELECT password_hash FROM admin_users WHERE id = ?", [current.id]);
      if (!verifyPassword(requiredString(body.current_password, "Current password", 8, 200), stringValue(user?.password_hash))) throw new ApiError(401, "Current password is incorrect");
      const password = requiredString(value, "New password", 8, 200);
      const policyError = passwordPolicyError(password);
      if (policyError) throw new ApiError(422, policyError);
      secretHash = hashPassword(password); value = "";
    }
    await execute("UPDATE user_change_requests SET status = 'superseded' WHERE user_id = ? AND change_type = ? AND status = 'awaiting_approval'", [current.id, changeType]);
    const created = await execute("INSERT INTO user_change_requests(user_id, change_type, proposed_value, proposed_secret_hash) VALUES (?, ?, ?, ?)", [current.id, changeType, value, secretHash]);
    const item = await firstRow("SELECT r.*, u.username, u.full_name FROM user_change_requests r JOIN admin_users u ON u.id = r.user_id WHERE r.id = ?", [Number(created.lastInsertRowid)]);
    return json({ ...item, proposed_value: changeType === "password" ? "••••••••" : value }, 201);
  }

  if (request.method === "GET" && path === "admin/account-approvals") {
    await authorizePermission(request, "access.account_change.review");
    const values = await rows("SELECT r.*, u.username, u.full_name FROM user_change_requests r JOIN admin_users u ON u.id = r.user_id ORDER BY r.requested_at DESC");
    return json(values.map((item) => ({ ...item, proposed_value: stringValue(item.change_type) === "password" ? "••••••••" : stringValue(item.proposed_value) })));
  }

  const accountReview = path.match(/^admin\/account-approvals\/(\d+)\/(approve|reject)$/);
  if (request.method === "POST" && accountReview) {
    const current = await authorizePermission(request, "access.account_change.review");
    const item = await firstRow("SELECT requests.*, users.username, users.full_name, users.is_super_admin AS target_is_super_admin FROM user_change_requests AS requests JOIN admin_users AS users ON users.id = requests.user_id WHERE requests.id = ?", [Number(accountReview[1])]);
    if (!item || stringValue(item.status) !== "awaiting_approval") throw new ApiError(409, "This request is no longer awaiting approval");
    if (numberValue(item.user_id) === current.id) throw new ApiError(409, "Another approving authority must review your own change");
    const changeType = stringValue(item.change_type);
    if (accountReview[2] === "approve") {
      if (["email", "secondary_email"].includes(changeType)) {
        throw new ApiError(409, "Legacy E-mail requests cannot be approved; use the protected Member or Super Admin E-mail workflow");
      }
      if (numberValue(item.target_is_super_admin)) {
        throw new ApiError(409, "Super Admin account changes must use Protected Access");
      }
    }
    const changedMail = accountReview[2] === "approve" && changeType === "password"
      ? await passwordChangedMail({
        userId: numberValue(item.user_id),
        username: stringValue(item.username),
        fullName: stringValue(item.full_name),
        request,
        eventKey: `admin-password-changed:account-request:${numberValue(item.id)}`,
      })
      : undefined;
    const batch = passwordReviewBatch({
      table: "user_change_requests",
      requestId: numberValue(item.id),
      decision: accountReview[2] as "approve" | "reject",
      reviewer: current,
      targetUserId: numberValue(item.user_id),
      targetName: stringValue(item.full_name) || stringValue(item.username),
      request,
      newValue: changeType === "password" ? stringValue(item.proposed_secret_hash) : stringValue(item.proposed_value),
      changeType: changeType === "password" ? "password" : "display_name",
      changedMail,
    });
    const results = await executeBatch(batch.statements);
    if (results?.[0]?.rowsAffected === 0) throw new ApiError(409, "This request is no longer awaiting approval");
    return json({ status: accountReview[2] === "approve" ? "approved" : "rejected" });
  }

  if (request.method === "PUT" && path === "admin/ui-settings") {
    await authorizePermission(request, "website.settings.edit");
    const body = await readJson(request);
    const seconds = integerValue(body.password_reveal_seconds, "Password visibility duration", 1, 10, 2);
    const density = optionalString(body.density, 24) || "compact";
    if (!new Set(["compact", "comfortable"]).has(density)) throw new ApiError(422, "Workspace density is invalid");
    const notificationsEnabled = body.notifications_enabled !== false;
    await execute("UPDATE admin_ui_settings SET password_reveal_seconds = ?, density = ?, notifications_enabled = ? WHERE id = 1", [seconds, density, notificationsEnabled]);
    return json(await uiSettings());
  }

  if (request.method === "GET" && path === "admin/password-resets") {
    await authorizePermission(request, "access.password_reset.review");
    const values = await rows("SELECT password_reset_requests.*, admin_users.username FROM password_reset_requests JOIN admin_users ON admin_users.id = password_reset_requests.user_id ORDER BY requested_at DESC");
    return json(values.map((row) => ({ id: numberValue(row.id), username: stringValue(row.username), status: stringValue(row.status), requested_at: stringValue(row.requested_at), reset_at: stringValue(row.reset_at), reviewed_at: stringValue(row.reviewed_at) })));
  }

  const review = path.match(/^admin\/password-resets\/(\d+)\/(approve|reject)$/);
  if (request.method === "POST" && review) {
    const user = await authorizePermission(request, "access.password_reset.review");
    const row = await firstRow("SELECT resets.*, users.username, users.full_name, users.is_super_admin AS target_is_super_admin FROM password_reset_requests AS resets JOIN admin_users AS users ON users.id = resets.user_id WHERE resets.id = ?", [Number(review[1])]);
    if (!row || stringValue(row.status) !== "awaiting_approval") throw new ApiError(409, "This request is no longer awaiting approval");
    if (review[2] === "approve") {
      if (numberValue(row.target_is_super_admin)) throw new ApiError(409, "Super Admin password changes must use Protected Access");
    }
    const changedMail = review[2] === "approve" ? await passwordChangedMail({
      userId: numberValue(row.user_id),
      username: stringValue(row.username),
      fullName: stringValue(row.full_name),
      request,
      eventKey: `admin-password-changed:legacy-reset:${numberValue(row.id)}`,
    }) : undefined;
    const batch = passwordReviewBatch({
      table: "password_reset_requests",
      requestId: numberValue(row.id),
      decision: review[2] as "approve" | "reject",
      reviewer: user,
      targetUserId: numberValue(row.user_id),
      targetName: stringValue(row.full_name) || stringValue(row.username),
      request,
      newValue: stringValue(row.proposed_password_hash),
      changeType: "password",
      changedMail,
    });
    const results = await executeBatch(batch.statements);
    if (results?.[0]?.rowsAffected === 0) throw new ApiError(409, "This request is no longer awaiting approval");
    return json({ status: review[2] === "approve" ? "approved" : "rejected" });
  }

  if (request.method === "GET" && path === "admin/notifications") {
    const user = await authorize(request);
    const may = (permission: PermissionCode) => user.is_super_admin || user.permissions.includes(permission);
    const membership = may("membership.application.view")
      ? numberValue((await firstRow("SELECT COUNT(*) AS count FROM membership_requests WHERE status = 'pending'"))?.count) : 0;
    const contact = may("contact.enquiry.view")
      ? numberValue((await firstRow("SELECT COUNT(*) AS count FROM contact_enquiries WHERE status = 'new'"))?.count) : 0;
    const password = may("access.password_reset.review")
      ? numberValue((await firstRow("SELECT COUNT(*) AS count FROM password_reset_requests WHERE status = 'awaiting_approval'"))?.count) : 0;
    const account = may("access.account_change.review")
      ? numberValue((await firstRow("SELECT COUNT(*) AS count FROM user_change_requests WHERE status = 'awaiting_approval'"))?.count) : 0;
    const expiring = may("membership.renewal.view")
      ? numberValue((await firstRow("SELECT COUNT(*) AS count FROM members WHERE is_deleted = 0 AND is_active = 1 AND date(end_date) BETWEEN date('now') AND date('now', '+45 days')"))?.count) : 0;
    const contentKinds = [
      may("content.program.view") ? "program" : "",
      may("content.library.view") ? "publication" : "",
      may("content.insight.view") ? "insight" : "",
    ].filter(Boolean);
    const content = contentKinds.length ? numberValue((await firstRow(
      `SELECT COUNT(*) AS count FROM content_entries WHERE workflow_status = 'upcoming'
       AND kind IN (${contentKinds.map(() => "?").join(", ")})`,
      contentKinds,
    ))?.count) : 0;
    const items = [
      { id: "membership", label: "Membership approvals", detail: "Applications awaiting review", count: membership, section: "membershipRequests" },
      { id: "contact", label: "Contact enquiries", detail: "New messages", count: contact, section: "contactEnquiries" },
      { id: "password", label: "Password approvals", detail: "New passwords awaiting clearance", count: password, section: "passwordResets" },
      { id: "account", label: "Account approvals", detail: "Display name or password changes", count: account, section: "passwordResets" },
      { id: "expiring", label: "Membership renewals", detail: "Members expiring within 45 days", count: expiring, section: "renewals" },
      { id: "content", label: "Upcoming content", detail: "Scheduled programs, publications and insights", count: content, section: "programs" },
    ].filter((item) => item.count > 0);
    return json({ total: membership + contact + password + account + expiring + content, items });
  }
  return undefined;
};
