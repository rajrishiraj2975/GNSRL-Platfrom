import { randomBytes } from "node:crypto";
import type { InStatement } from "@libsql/client/web";
import type { AuthorizedUser } from "./security";
import { requestTimezone, type OutboxEvent } from "./transactionalEvents";

type ReviewTable = "user_change_requests" | "password_reset_requests";

type ReviewInput = {
  table: ReviewTable;
  requestId: number;
  decision: "approve" | "reject";
  reviewer: AuthorizedUser;
  targetUserId: number;
  targetName: string;
  request: Request;
  newValue: string;
  changeType: "display_name" | "password";
  changedMail?: OutboxEvent;
};

const markerValue = () => `reviewed:${new Date().toISOString()}:${randomBytes(8).toString("hex")}`;

export const passwordReviewBatch = (input: ReviewInput) => {
  const marker = markerValue();
  const approved = input.decision === "approve";
  const status = approved ? "approved" : "rejected";
  const area = input.table === "user_change_requests" ? "Account Approvals" : "Password Resets";
  const path = input.table === "user_change_requests"
    ? `admin/account-approvals/${input.requestId}/${input.decision}`
    : `admin/password-resets/${input.requestId}/${input.decision}`;
  const exists = `EXISTS (SELECT 1 FROM ${input.table}
    WHERE id = ? AND status = ? AND reviewed_at = ? AND reviewed_by = ?)`;
  const eventKey = `password-review:${input.table}:${input.requestId}:${input.decision}`;
  const statements: InStatement[] = [{
    sql: `UPDATE ${input.table} SET status = ?, reviewed_at = ?, reviewed_by = ?
      WHERE id = ? AND status = 'awaiting_approval'`,
    args: [status, marker, input.reviewer.id, input.requestId],
  }];

  if (approved) {
    const column = input.changeType === "password" ? "password_hash" : "display_name";
    statements.push({
      sql: `UPDATE admin_users SET ${column} = ? WHERE id = ? AND ${exists}`,
      args: [input.newValue, input.targetUserId, input.requestId, status, marker, input.reviewer.id],
    });
    if (input.changeType === "password") {
      if (!input.changedMail) throw new Error("Password approval requires its mandatory security E-mail");
      statements.push({
        sql: `UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP
          WHERE user_id = ? AND ended_at IS NULL AND ${exists}`,
        args: [input.targetUserId, input.requestId, status, marker, input.reviewer.id],
      }, {
        sql: `INSERT OR IGNORE INTO outbox_events(
          event_key, event_type, aggregate_type, aggregate_id, payload_json, available_at
        ) SELECT ?, ?, ?, ?, ?, ? WHERE ${exists}`,
        args: [
          input.changedMail.eventKey!,
          input.changedMail.eventType,
          input.changedMail.aggregateType,
          String(input.changedMail.aggregateId),
          JSON.stringify(input.changedMail.payload),
          input.changedMail.availableAt ?? new Date().toISOString(),
          input.requestId,
          status,
          marker,
          input.reviewer.id,
        ],
      });
    }
  }

  const reviewerName = input.reviewer.full_name || input.reviewer.username;
  statements.push({
    sql: `INSERT INTO admin_audit_logs(
      actor_user_id, actor_name, actor_email, action, area, summary,
      http_method, request_path, target_id, status_code, actor_timezone, event_key
    ) SELECT ?, ?, ?, ?, ?, ?, 'POST', ?, ?, 200, ?, ?
      WHERE ${exists}
      AND NOT EXISTS (SELECT 1 FROM admin_audit_logs WHERE event_key = ?)`,
    args: [
      input.reviewer.id,
      reviewerName,
      input.reviewer.username,
      approved ? "Approved" : "Rejected",
      area,
      `${reviewerName} ${status} ${area} #${input.requestId} for ${input.targetName}.`,
      path,
      String(input.requestId),
      requestTimezone(input.request),
      eventKey,
      input.requestId,
      status,
      marker,
      input.reviewer.id,
      eventKey,
    ],
  });
  return { marker, statements };
};
