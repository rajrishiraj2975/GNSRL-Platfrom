import { randomUUID } from "node:crypto";
import { execute, executeBatch, firstRow, rows, stringValue } from "./database";
import { sendProviderEmail } from "./emailDeliveryProvider";
import { normalizeEmailTemplateValues } from "./emailTemplateFormatting";
import { mailFlowById, type StandardMailFlowId } from "./modules/membership/mailFlowCatalog";

export type EmailAttachment = {
  filename: string;
  content: string;
  contentType?: string;
};

type EmailWorkflowPayload = {
  messageType: string;
  recipient: string;
  values: Record<string, string>;
  attachments?: EmailAttachment[];
};

type EmailTestPayload = {
  recipient: string;
  sender: string;
  subject: string;
  content: string;
  templateId?: number;
  replyTo?: string;
};

const render = (source: string, values: Record<string, string>) => Object.entries(values)
  .reduce((value, [key, replacement]) => value.replaceAll(`{${key}}`, replacement), source)
  .replace(/\{[a-z][a-z0-9_]*\}/g, "");

const parsePayload = (value: unknown): EmailWorkflowPayload | undefined => {
  try {
    const parsed = JSON.parse(String(value ?? "{}")) as EmailWorkflowPayload;
    if (!parsed.messageType || !parsed.recipient || !parsed.values) return undefined;
    return parsed;
  } catch {
    return undefined;
  }
};

const parseTestPayload = (value: unknown): EmailTestPayload | undefined => {
  try {
    const parsed = JSON.parse(String(value ?? "{}")) as EmailTestPayload;
    if (!parsed.recipient?.trim() || !parsed.subject?.trim() || !parsed.content?.trim()) return undefined;
    return parsed;
  } catch {
    return undefined;
  }
};

const protectedWorkflowRequirements: Readonly<Record<string, readonly string[]>> = Object.freeze({
  audit_archive: ["full_name", "deleted_by", "record_count", "archive_link", "archive_format", "deleted_at"],
  admin_password_reset: ["full_name", "password_reset_url", "link_expiry"],
  admin_password_changed: ["full_name", "password_changed_at", "session_status", "admin_login_url", "support_email"],
});

const processingLeaseMilliseconds = 15 * 60 * 1_000;
const processingLeaseCutoff = () => new Date(Date.now() - processingLeaseMilliseconds).toISOString();

export const queueEmailWorkflow = async (
  messageType: string,
  recipient: string,
  values: Record<string, string>,
  options: { eventKey?: string; attachments?: EmailAttachment[]; availableAt?: string } = {},
) => {
  const eventKey = options.eventKey ?? randomUUID();
  await execute(
    `INSERT OR IGNORE INTO outbox_events(
      event_key, event_type, aggregate_type, aggregate_id, payload_json, available_at
    ) VALUES (?, 'email.workflow', 'email', ?, ?, ?)`,
    [
      eventKey,
      recipient,
      JSON.stringify({ messageType, recipient, values, attachments: options.attachments ?? [] }),
      options.availableAt ?? new Date().toISOString(),
    ],
  );
  return eventKey;
};

const materializeEmail = async (event: Record<string, unknown>) => {
  if (String(event.event_type) === "email.test") {
    const payload = parseTestPayload(event.payload_json);
    if (!payload) throw new Error("Test E-mail outbox payload is invalid");
    await execute(
      `INSERT OR IGNORE INTO email_delivery_logs(
        template_id, recipient, sender_email, subject, content, status,
        scheduled_for, idempotency_key, attachments_json, reply_to_email
      ) VALUES (?, ?, ?, ?, ?, 'queued', ?, ?, '[]', ?)`,
      [
        payload.templateId ?? null,
        payload.recipient,
        payload.sender,
        payload.subject,
        payload.content,
        new Date().toISOString(),
        String(event.event_key),
        payload.replyTo ?? "",
      ],
    );
    return;
  }
  const payload = parsePayload(event.payload_json);
  if (!payload) throw new Error("Email outbox payload is invalid");
  const flow = mailFlowById[payload.messageType as StandardMailFlowId];
  const requiredValues = flow?.requiredVariables ?? protectedWorkflowRequirements[payload.messageType];
  if (!requiredValues) throw new Error(`Email workflow type is not registered: ${payload.messageType}`);
  const protectedWorkflow = payload.messageType in protectedWorkflowRequirements;
  const missingValues = requiredValues.filter((variable) => !payload.values[variable]?.trim());
  if (missingValues.length) {
    throw new Error(`Email workflow payload is missing: ${missingValues.join(", ")}`);
  }
  const template = await firstRow(
    `SELECT templates.*, settings.sender_name AS system_sender_name,
       settings.sender_email AS system_sender, settings.reply_to_email AS system_reply_to
     FROM email_message_templates AS templates
     INNER JOIN email_message_purposes AS purposes ON purposes.slug = templates.message_type
     LEFT JOIN system_email_settings AS settings ON settings.id = 1
     WHERE templates.message_type = ? AND (
       ? = 1 OR (
         templates.is_active = 1 AND templates.send_automatically = 1
         AND purposes.is_active = 1 AND purposes.is_deleted = 0
       )
     )
     ORDER BY templates.updated_at DESC, templates.id DESC LIMIT 1`,
    [payload.messageType, protectedWorkflow ? 1 : 0],
  );
  if (!template) {
    if (protectedWorkflow) throw new Error(`Mandatory E-mail workflow template is unavailable: ${payload.messageType}`);
    return;
  }
  const delayMinutes = payload.messageType === "membership_renewal"
    || payload.messageType === "membership_deactivated"
    || protectedWorkflow
    || flow?.control === "mandatory_automatic"
    ? 0
    : Math.max(0, Math.min(600, Number(template.delay_minutes ?? 0)));
  const scheduledFor = new Date(Date.now() + delayMinutes * 60_000).toISOString();
  const senderEmail = stringValue(template.system_sender) || stringValue(template.sender_email);
  const senderName = stringValue(template.system_sender_name).replace(/[<>\r\n]/g, "").trim();
  const sender = senderName && senderEmail ? `${senderName} <${senderEmail}>` : senderEmail;
  const templateValues = normalizeEmailTemplateValues(payload.values);
  await execute(
    `INSERT OR IGNORE INTO email_delivery_logs(
      template_id, recipient, sender_email, subject, content, status,
      scheduled_for, idempotency_key, attachments_json, reply_to_email
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      Number(template.id),
      payload.recipient,
      sender,
      render(stringValue(template.subject), templateValues),
      render(stringValue(template.content), templateValues),
      delayMinutes ? "scheduled" : "queued",
      scheduledFor,
      String(event.event_key),
      JSON.stringify(payload.attachments ?? []),
      stringValue(template.system_reply_to),
    ],
  );
};

export const processEmailOutbox = async (limit = 50) => {
  const leaseCutoff = processingLeaseCutoff();
  await execute(
    `UPDATE outbox_events SET status = 'failed', locked_at = NULL,
      last_error = CASE WHEN TRIM(last_error) = '' THEN 'Processing lease expired after maximum attempts' ELSE last_error END
     WHERE status = 'processing' AND attempt_count >= 5
       AND datetime(COALESCE(locked_at, created_at)) <= datetime(?)`,
    [leaseCutoff],
  );
  const due = await rows(
    `SELECT * FROM outbox_events
     WHERE event_type IN ('email.workflow', 'email.test') AND attempt_count < 5 AND (
       (status IN ('pending', 'failed') AND datetime(available_at) <= CURRENT_TIMESTAMP)
       OR (status = 'processing' AND datetime(COALESCE(locked_at, created_at)) <= datetime(?))
     )
     ORDER BY available_at, id LIMIT ?`,
    [leaseCutoff, limit],
  );
  let completed = 0;
  for (const event of due) {
    const claimed = await execute(
      `UPDATE outbox_events SET status = 'processing', locked_at = CURRENT_TIMESTAMP,
        attempt_count = attempt_count + 1
       WHERE id = ? AND attempt_count < 5 AND (
         (status IN ('pending', 'failed') AND datetime(available_at) <= CURRENT_TIMESTAMP)
         OR (status = 'processing' AND datetime(COALESCE(locked_at, created_at)) <= datetime(?))
       )`,
      [Number(event.id), leaseCutoff],
    );
    if (!claimed.rowsAffected) continue;
    try {
      await materializeEmail(event as Record<string, unknown>);
      await execute(
        "UPDATE outbox_events SET status = 'completed', processed_at = CURRENT_TIMESTAMP, locked_at = NULL, last_error = '' WHERE id = ?",
        [Number(event.id)],
      );
      completed += 1;
    } catch (error) {
      await execute(
        `UPDATE outbox_events SET status = 'failed', last_error = ?,
          locked_at = NULL, available_at = datetime('now', '+' || MIN(60, attempt_count * 5) || ' minutes')
         WHERE id = ?`,
        [error instanceof Error ? error.message : "Email event processing failed", Number(event.id)],
      );
    }
  }
  return completed;
};

export const processEmailOutboxEvent = async (eventKey: string) => {
  const event = await firstRow(
    `SELECT * FROM outbox_events WHERE event_key = ?
      AND event_type IN ('email.workflow', 'email.test')`,
    [eventKey],
  );
  if (!event || String(event.status) === "completed") return Boolean(event);
  const leaseCutoff = processingLeaseCutoff();
  const claimed = await execute(
    `UPDATE outbox_events SET status = 'processing', locked_at = CURRENT_TIMESTAMP,
      attempt_count = attempt_count + 1
     WHERE id = ? AND attempt_count < 5 AND (
       (status IN ('pending', 'failed') AND datetime(available_at) <= CURRENT_TIMESTAMP)
       OR (status = 'processing' AND datetime(COALESCE(locked_at, created_at)) <= datetime(?))
     )`,
    [Number(event.id), leaseCutoff],
  );
  if (!claimed.rowsAffected) return false;
  try {
    await materializeEmail(event as Record<string, unknown>);
    await execute(
      "UPDATE outbox_events SET status = 'completed', processed_at = CURRENT_TIMESTAMP, locked_at = NULL, last_error = '' WHERE id = ?",
      [Number(event.id)],
    );
    return true;
  } catch (error) {
    await execute(
      `UPDATE outbox_events SET status = 'failed', last_error = ?,
        locked_at = NULL, available_at = datetime('now', '+' || MIN(60, attempt_count * 5) || ' minutes')
       WHERE id = ?`,
      [error instanceof Error ? error.message : "Email event processing failed", Number(event.id)],
    );
    return false;
  }
};

const attachments = (value: unknown): EmailAttachment[] => {
  try {
    const parsed = JSON.parse(String(value ?? "[]"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const sendDelivery = async (delivery: Record<string, unknown>) => {
  return sendProviderEmail({
    sender: String(delivery.sender_email ?? "").trim(),
    recipient: String(delivery.recipient),
    subject: String(delivery.subject),
    content: String(delivery.content),
    idempotencyKey: String(delivery.idempotency_key || `delivery-${delivery.id}`),
    attachments: attachments(delivery.attachments_json),
    replyTo: String(delivery.reply_to_email || "").trim(),
  });
};

export const processEmailDeliveries = async (limit = 50) => {
  const leaseCutoff = processingLeaseCutoff();
  await execute(
    `UPDATE email_delivery_logs SET status = 'failed',
      error_message = CASE WHEN TRIM(error_message) = '' THEN 'Delivery lease expired after maximum attempts' ELSE error_message END
     WHERE status = 'processing' AND attempt_count >= 5
       AND datetime(COALESCE(last_attempt_at, created_at)) <= datetime(?)`,
    [leaseCutoff],
  );
  const due = await rows(
    `SELECT * FROM email_delivery_logs
     WHERE attempt_count < 5 AND (
       (status IN ('queued', 'scheduled', 'failed')
         AND datetime(COALESCE(scheduled_for, created_at)) <= CURRENT_TIMESTAMP)
       OR (status = 'processing' AND datetime(COALESCE(last_attempt_at, created_at)) <= datetime(?))
     )
     ORDER BY COALESCE(scheduled_for, created_at), id LIMIT ?`,
    [leaseCutoff, limit],
  );
  let accepted = 0;
  for (const delivery of due) {
    const claimed = await execute(
      `UPDATE email_delivery_logs SET status = 'processing',
        attempt_count = attempt_count + 1, last_attempt_at = CURRENT_TIMESTAMP
       WHERE id = ? AND attempt_count < 5 AND (
         (status IN ('queued', 'scheduled', 'failed')
           AND datetime(COALESCE(scheduled_for, created_at)) <= CURRENT_TIMESTAMP)
         OR (status = 'processing' AND datetime(COALESCE(last_attempt_at, created_at)) <= datetime(?))
       )`,
      [Number(delivery.id), leaseCutoff],
    );
    if (!claimed.rowsAffected) continue;
    try {
      const providerAcceptance = await sendDelivery(delivery as Record<string, unknown>);
      await execute(
        `UPDATE email_delivery_logs SET status = 'accepted', error_message = '',
          accepted_at = CURRENT_TIMESTAMP,
          provider_message_id = ?, last_attempt_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [providerAcceptance.messageId, Number(delivery.id)],
      );
      accepted += 1;
    } catch (error) {
      const attempts = Number(delivery.attempt_count ?? 0) + 1;
      const detail = error instanceof Error ? error.message : "E-mail delivery failed";
      await executeBatch([
        {
          sql: `UPDATE email_delivery_logs SET status = 'failed', error_message = ?,
            attempt_count = ?, last_attempt_at = CURRENT_TIMESTAMP,
            scheduled_for = datetime('now', '+' || MIN(60, ? * 5) || ' minutes') WHERE id = ?`,
          args: [detail, attempts, attempts, Number(delivery.id)],
        },
      ]);
      console.error("GNSRL automatic E-mail delivery failed", {
        deliveryId: Number(delivery.id),
        templateId: Number(delivery.template_id ?? 0),
        recipientDomain: String(delivery.recipient ?? "").split("@").at(-1) ?? "",
        attempt: attempts,
        detail,
      });
    }
  }
  return accepted;
};

export const processEmailDeliveryByKey = async (idempotencyKey: string) => {
  const delivery = await firstRow(
    "SELECT * FROM email_delivery_logs WHERE idempotency_key = ?",
    [idempotencyKey],
  );
  if (!delivery || ["accepted", "sent"].includes(String(delivery.status))) return Boolean(delivery);
  const claimed = await execute(
    `UPDATE email_delivery_logs SET status = 'processing',
      attempt_count = attempt_count + 1, last_attempt_at = CURRENT_TIMESTAMP
     WHERE id = ? AND attempt_count < 5
       AND status IN ('queued', 'scheduled', 'failed')`,
    [Number(delivery.id)],
  );
  if (!claimed.rowsAffected) return false;
  try {
    const providerAcceptance = await sendDelivery(delivery as Record<string, unknown>);
    await execute(
      `UPDATE email_delivery_logs SET status = 'accepted', error_message = '',
        accepted_at = CURRENT_TIMESTAMP,
        provider_message_id = ?, last_attempt_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [providerAcceptance.messageId, Number(delivery.id)],
    );
    return true;
  } catch (error) {
    const attempts = Number(delivery.attempt_count ?? 0) + 1;
    await executeBatch([{
      sql: `UPDATE email_delivery_logs SET status = 'failed', error_message = ?,
        attempt_count = ?, last_attempt_at = CURRENT_TIMESTAMP,
        scheduled_for = datetime('now', '+' || MIN(60, ? * 5) || ' minutes') WHERE id = ?`,
      args: [error instanceof Error ? error.message : "E-mail delivery failed", attempts, attempts, Number(delivery.id)],
    }]);
    return false;
  }
};
