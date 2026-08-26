import type { InStatement } from "@libsql/client/web";
import { randomUUID } from "node:crypto";
import { executeBatch } from "./database";
import type { AuthorizedUser } from "./security";

export type AuditMutation = {
  action: string;
  area: string;
  summary: string;
  method: string;
  path: string;
  targetId?: string;
  statusCode?: number;
};

export type OutboxEvent = {
  eventType: string;
  aggregateType: string;
  aggregateId: string | number;
  payload: Record<string, unknown>;
  availableAt?: string;
  eventKey?: string;
};

const displayName = (user: Pick<AuthorizedUser, "full_name" | "username">) =>
  user.full_name.trim() || user.username;

export const requestTimezone = (request: Request) => {
  const supplied = request.headers.get("x-gnsrl-timezone")?.trim() || "UTC";
  try {
    new Intl.DateTimeFormat("en", { timeZone: supplied }).format();
    return supplied;
  } catch {
    return "UTC";
  }
};

export const auditInsertStatement = (
  user: Pick<AuthorizedUser, "id" | "username" | "full_name">,
  audit: AuditMutation,
  timezone = "UTC",
  eventKey = randomUUID(),
): InStatement => ({
  sql: `INSERT INTO admin_audit_logs(
    actor_user_id, actor_name, actor_email, action, area, summary,
    http_method, request_path, target_id, status_code, actor_timezone, event_key
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  args: [
    user.id,
    displayName(user),
    user.username,
    audit.action,
    audit.area,
    audit.summary,
    audit.method,
    audit.path,
    audit.targetId ?? "",
    audit.statusCode ?? 200,
    timezone,
    eventKey,
  ],
});

export const outboxInsertStatement = (event: OutboxEvent): InStatement => ({
  sql: `INSERT INTO outbox_events(
    event_key, event_type, aggregate_type, aggregate_id, payload_json, available_at
  ) VALUES (?, ?, ?, ?, ?, ?)`,
  args: [
    event.eventKey ?? randomUUID(),
    event.eventType,
    event.aggregateType,
    String(event.aggregateId),
    JSON.stringify(event.payload),
    event.availableAt ?? new Date().toISOString(),
  ],
});

/** Commits the business change, its Audit event and any asynchronous work together. */
export const executeAuditedMutation = async ({
  statements,
  user,
  audit,
  request,
  outbox = [],
}: {
  statements: InStatement[];
  user: AuthorizedUser;
  audit: AuditMutation;
  request: Request;
  outbox?: OutboxEvent[];
}) => executeBatch([
  ...statements,
  auditInsertStatement(user, audit, requestTimezone(request)),
  ...outbox.map(outboxInsertStatement),
]);

