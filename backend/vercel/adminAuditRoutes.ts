import { executeBatch, firstRow, numberValue, rows, stringValue } from "./database";
import { ApiError, json } from "./http";
import { authorize, type AuthorizedUser } from "./security";
import JSZip from "jszip";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { outboxInsertStatement, requestTimezone } from "./transactionalEvents";

const requireSuperAdmin = async (request: Request) => {
  const user = await authorize(request);
  if (!user.is_super_admin) throw new ApiError(403, "Only the Super Admin can access the Audit Log");
  return user;
};

const lockState = async () => {
  const setting = await firstRow(
    `SELECT delete_locked_until,
      CASE WHEN delete_locked_until != '' AND datetime(delete_locked_until) > CURRENT_TIMESTAMP THEN 1 ELSE 0 END AS is_locked
     FROM admin_audit_settings WHERE id = 1`,
  );
  return {
    delete_locked_until: stringValue(setting?.delete_locked_until),
    delete_locked: Boolean(numberValue(setting?.is_locked)),
  };
};

const requireDeletionUnlocked = async () => {
  const state = await lockState();
  if (state.delete_locked) {
    throw new ApiError(409, `Audit deletion is locked until ${state.delete_locked_until} UTC`);
  }
};

const displayName = (user: AuthorizedUser) => user.full_name.trim() || user.username;

const auditView = (row: Awaited<ReturnType<typeof rows>>[number]) => ({
  id: numberValue(row.id),
  actor_user_id: numberValue(row.actor_user_id),
  actor_name: stringValue(row.actor_name),
  actor_email: stringValue(row.actor_email),
  action: stringValue(row.action),
  area: stringValue(row.area),
  summary: stringValue(row.summary),
  http_method: stringValue(row.http_method),
  request_path: stringValue(row.request_path),
  target_id: stringValue(row.target_id),
  status_code: numberValue(row.status_code),
  created_at: stringValue(row.created_at),
  actor_timezone: stringValue(row.actor_timezone) || "UTC",
});

const csvValue = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;

const archiveRecords = async (
  records: ReturnType<typeof auditView>[],
  user: AuthorizedUser,
  request: Request,
) => {
  const zip = new JSZip();
  zip.file("audit-records.json", JSON.stringify(records, null, 2));
  const headers = Object.keys(records[0] ?? { id: "" });
  zip.file("audit-records.csv", [headers.map(csvValue).join(","), ...records.map((record) => headers.map((header) => csvValue(record[header as keyof typeof record])).join(","))].join("\n"));
  zip.file("README.txt", "This archive was created automatically before GNSRL Audit records were deleted. Timestamps are stored in UTC; actor_timezone records the administrator's local display timezone.");
  const content = await zip.generateAsync({ type: "base64", compression: "DEFLATE", compressionOptions: { level: 9 } });
  const byteSize = Buffer.byteLength(content, "base64");
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const timestamp = new Date().toISOString().replaceAll(":", "-").replace(/\.\d{3}Z$/, "Z");
  const fileName = `gnsrl-audit-${timestamp}.zip`;
  const publicUrl = (process.env.PUBLIC_SITE_URL || new URL(request.url).origin).replace(/\/$/, "");
  const link = `${publicUrl}/api/audit-archives/${token}`;
  const attachmentLimit = Math.max(1, Number(process.env.AUDIT_EMAIL_ATTACHMENT_LIMIT_MB ?? 5)) * 1_048_576;
  return {
    content, byteSize, tokenHash, fileName, link,
    archiveId: randomUUID(),
    attachments: byteSize <= attachmentLimit ? [{ filename: fileName, content, contentType: "application/zip" }] : [],
    delivery: byteSize <= attachmentLimit ? "ZIP attachment and protected link" : "Protected link (archive exceeds the E-mail attachment limit)",
    actor: displayName(user),
  };
};

const archiveStatements = async (
  request: Request,
  user: AuthorizedUser,
  records: ReturnType<typeof auditView>[],
) => {
  const archive = await archiveRecords(records, user, request);
  const superAdmins = await rows(
    "SELECT username, full_name, primary_email_verified, sa_slot FROM admin_users WHERE is_super_admin = 1 AND sa_slot IN ('primary', 'secondary') ORDER BY CASE sa_slot WHEN 'primary' THEN 1 ELSE 2 END, id",
  );
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!superAdmins.some((recipient) => stringValue(recipient.sa_slot) === "primary")) {
    throw new ApiError(409, "Audit deletion requires the protected Primary Super Admin recipient");
  }
  if (superAdmins.some((recipient) => !numberValue(recipient.primary_email_verified) || !emailPattern.test(stringValue(recipient.username)))) {
    throw new ApiError(409, "Every occupied Super Admin slot requires a verified communication E-mail before Audit deletion");
  }
  const archiveInsert = {
    sql: `INSERT INTO audit_archives(
      download_token_hash, file_name, byte_size, content_base64, record_count, created_by, expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, datetime('now', '+30 days'))`,
    args: [archive.tokenHash, archive.fileName, archive.byteSize, archive.content, records.length, user.id],
  };
  const deletedAt = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium", timeStyle: "long", timeZone: requestTimezone(request),
  }).format(new Date());
  const notifications = superAdmins.map((recipient) => outboxInsertStatement({
    eventKey: randomUUID(), eventType: "email.workflow", aggregateType: "audit_archive", aggregateId: archive.archiveId,
    payload: {
      messageType: "audit_archive",
      recipient: stringValue(recipient.username),
      values: {
        full_name: stringValue(recipient.full_name) || stringValue(recipient.username),
        deleted_by: archive.actor,
        record_count: String(records.length),
        archive_link: archive.link,
        archive_format: archive.delivery,
        deleted_at: deletedAt,
      },
      attachments: archive.attachments,
    },
  }));
  return [archiveInsert, ...notifications];
};

export const handleAdminAuditRoutes = async (request: Request, path: string) => {
  if (request.method === "GET" && path === "admin/audit-logs") {
    await requireSuperAdmin(request);
    const [items, count, state] = await Promise.all([
      rows("SELECT * FROM admin_audit_logs ORDER BY datetime(created_at) DESC, id DESC LIMIT 500"),
      firstRow("SELECT COUNT(*) AS count FROM admin_audit_logs"),
      lockState(),
    ]);
    return json({ items: items.map(auditView), total: numberValue(count?.count), ...state });
  }

  const deleteMatch = path.match(/^admin\/audit-logs\/(\d+)$/);
  if (request.method === "DELETE" && deleteMatch) {
    const user = await requireSuperAdmin(request);
    await requireDeletionUnlocked();
    const id = Number(deleteMatch[1]);
    const record = await firstRow("SELECT id, summary FROM admin_audit_logs WHERE id = ?", [id]);
    if (!record) throw new ApiError(404, "Audit record not found");
    const name = displayName(user);
    const archived = await rows("SELECT * FROM admin_audit_logs WHERE id = ?", [id]);
    const preservation = await archiveStatements(request, user, archived.map(auditView));
    await executeBatch([
      ...preservation,
      { sql: "DELETE FROM admin_audit_logs WHERE id = ?", args: [id] },
      {
        sql: `INSERT INTO admin_audit_logs(
          actor_user_id, actor_name, actor_email, action, area, summary,
          http_method, request_path, target_id, status_code, actor_timezone
        ) VALUES (?, ?, ?, 'Deleted audit record', 'Audit Log', ?, 'DELETE', ?, ?, 200, ?)`,
        args: [user.id, name, user.username, `SA - "${name}" has deleted audit record #${id}; a protected archive notification was queued for all Super Admins.`, path, String(id), requestTimezone(request)],
      },
    ]);
    return json({ status: "deleted" });
  }

  if (request.method === "DELETE" && path === "admin/audit-logs") {
    const user = await requireSuperAdmin(request);
    await requireDeletionUnlocked();
    const count = numberValue((await firstRow("SELECT COUNT(*) AS count FROM admin_audit_logs"))?.count);
    if (!count) throw new ApiError(409, "There are no Audit records to delete");
    const lockUntil = stringValue((await firstRow("SELECT datetime('now', '+3 days') AS value"))?.value);
    const name = displayName(user);
    const archived = (await rows("SELECT * FROM admin_audit_logs ORDER BY id")).map(auditView);
    const preservation = await archiveStatements(request, user, archived);
    await executeBatch([
      ...preservation,
      { sql: "UPDATE admin_audit_settings SET delete_locked_until = ? WHERE id = 1", args: [lockUntil] },
      { sql: "DELETE FROM admin_audit_logs" },
      {
        sql: `INSERT INTO admin_audit_logs(
          actor_user_id, actor_name, actor_email, action, area, summary,
          http_method, request_path, status_code, actor_timezone
        ) VALUES (?, ?, ?, 'Cleared audit log', 'Audit Log', ?, 'DELETE', 'admin/audit-logs', 200, ?)`,
        args: [user.id, name, user.username, `SA - "${name}" has deleted all audit records (${count} records); a protected archive notification was queued for all Super Admins.`, requestTimezone(request)],
      },
    ]);
    return json({ status: "cleared", deleted_count: count, delete_locked_until: lockUntil, delete_locked: true });
  }

  return undefined;
};
