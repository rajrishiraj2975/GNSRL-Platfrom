import { execute, firstRow, rows, stringValue } from "./database";
import { ApiError, booleanValue, emailValue, integerValue, json, readJson, requiredString } from "./http";
import { authorizePermission, requirePermission } from "./security";
import { processEmailDeliveries, processEmailOutbox, queueEmailWorkflow } from "./emailOutbox";
import {
  adminOnboardingMailFlowIds,
  configurableMailFlowIds,
  mailFlowById,
  missingRequiredTemplateVariables,
  resolveMailFlowControl,
  type StandardMailFlowId,
} from "./modules/membership/mailFlowCatalog";
import { executeAuditedMutation } from "./transactionalEvents";

const purposeKeys = [...configurableMailFlowIds, ...adminOnboardingMailFlowIds];
const fixedEmailPurposes = Object.fromEntries(
  purposeKeys.map((key) => [key, mailFlowById[key].name]),
) as Record<StandardMailFlowId, string>;
const purposePlaceholders = purposeKeys.map(() => "?").join(", ");

export const emailMessagePurposeView = (row: Record<string, unknown>) => ({
  id: Number(row.id ?? 0), slug: stringValue(row.slug as never), label: stringValue(row.label as never),
  description: stringValue(row.description as never), is_active: Boolean(Number(row.is_active ?? 0)),
  is_system: Boolean(Number(row.is_system ?? 0)), created_at: stringValue(row.created_at as never),
  updated_at: stringValue(row.updated_at as never),
});

export const emailMessageView = (row: Record<string, unknown>) => ({
  id: Number(row.id ?? 0), message_type: stringValue(row.message_type as never),
  name: stringValue(row.name as never), subject: stringValue(row.subject as never),
  content: stringValue(row.content as never), sender_email: stringValue(row.sender_email as never),
  delay_minutes: Number(row.delay_minutes ?? 0), is_active: Boolean(Number(row.is_active ?? 0)),
  renewal_notice_days: Number(row.renewal_notice_days ?? 30),
  renewal_frequency_days: Number(row.renewal_frequency_days ?? 3),
  send_automatically: Boolean(Number(row.send_automatically ?? 0)),
  created_at: stringValue(row.created_at as never), updated_at: stringValue(row.updated_at as never),
});

const messagePayload = async (request: Request) => {
  const body = await readJson(request);
  const messageType = requiredString(body.message_type, "Message purpose", 2, 80) as StandardMailFlowId;
  if (!purposeKeys.includes(messageType)) throw new ApiError(422, "Select a valid fixed email purpose");
  const renewalNoticeDays = integerValue(body.renewal_notice_days, "Renewal notice", 30, 60, 30);
  const renewalFrequencyDays = integerValue(body.renewal_frequency_days, "Renewal frequency", 1, 5, 3);
  if (![30, 45, 60].includes(renewalNoticeDays)) throw new ApiError(422, "Renewal notice must be 30, 45 or 60 days");
  if (![1, 3, 5].includes(renewalFrequencyDays)) throw new ApiError(422, "Renewal frequency must be 1, 3 or 5 days");
  const subject = requiredString(body.subject, "Subject", 2, 240);
  const content = requiredString(body.content, "Email content", 2, 20_000);
  const flow = mailFlowById[messageType];
  const missingVariables = missingRequiredTemplateVariables(flow, subject, content);
  if (missingVariables.length) {
    throw new ApiError(422, `Keep these required variables in the template: ${missingVariables.map((item) => `{${item}}`).join(", ")}`);
  }
  const control = resolveMailFlowControl(flow, {
    isActive: booleanValue(body.is_active, true),
    sendAutomatically: booleanValue(body.send_automatically, true),
  });
  return {
    messageType,
    subject,
    content,
    senderEmail: body.sender_email ? emailValue(body.sender_email) : "",
    delayMinutes: messageType === "membership_renewal" ? 0 : integerValue(body.delay_minutes, "Delay in minutes", 0, 600, 0),
    renewalNoticeDays,
    renewalFrequencyDays,
    isActive: control.isActive,
    sendAutomatically: control.sendAutomatically,
  };
};

export const processDueEmailDeliveries = async () => {
  await processMembershipRenewalReminders();
  const materialized = await processEmailOutbox();
  const sent = await processEmailDeliveries();
  return { materialized, sent };
};

const processMembershipRenewalReminders = async () => {
  const template = await firstRow(
    `SELECT templates.* FROM email_message_templates AS templates
      INNER JOIN email_message_purposes AS purposes ON purposes.slug = templates.message_type
      WHERE templates.message_type = 'membership_renewal' AND templates.is_active = 1
      AND templates.send_automatically = 1 AND purposes.is_active = 1 AND purposes.is_deleted = 0
      ORDER BY templates.updated_at DESC, templates.id DESC LIMIT 1`,
  );
  if (!template) return 0;
  const noticeDays = [30, 45, 60].includes(Number(template.renewal_notice_days)) ? Number(template.renewal_notice_days) : 30;
  const frequencyDays = [1, 3, 5].includes(Number(template.renewal_frequency_days)) ? Number(template.renewal_frequency_days) : 3;
  const members = await rows(
    "SELECT * FROM members WHERE is_deleted = 0 AND is_active = 1 AND email != '' AND date(end_date) BETWEEN date('now') AND date('now', '+' || ? || ' days')",
    [noticeDays],
  );
  let created = 0;
  for (const member of members) {
    const recent = await firstRow(
      "SELECT id FROM email_delivery_logs WHERE template_id = ? AND recipient = ? AND datetime(created_at) > datetime('now', '-' || ? || ' days') ORDER BY created_at DESC LIMIT 1",
      [Number(template.id), stringValue(member.email), frequencyDays],
    );
    if (recent) continue;
    const endDate = stringValue(member.end_date);
    const daysRemaining = Math.max(0, Math.ceil((new Date(`${endDate}T00:00:00Z`).getTime() - Date.now()) / 86_400_000));
    await queueEmailWorkflow("membership_renewal", stringValue(member.email), {
      full_name: stringValue(member.full_name),
      email: stringValue(member.email),
      membership_id: stringValue(member.membership_id),
      membership_start_date: stringValue(member.start_date),
      membership_end_date: endDate,
      renewal_days_remaining: String(daysRemaining),
    }, { eventKey: `membership-renewal:${Number(member.id)}:${new Date().toISOString().slice(0, 10)}` });
    created += 1;
  }
  return created;
};

export const deliverConfiguredMessage = async (messageType: string, recipient: string, values: Record<string, string>) => {
  if (!purposeKeys.includes(messageType as StandardMailFlowId)) return "not_configured";
  await queueEmailWorkflow(messageType, recipient, values);
  return "queued";
};

export const handleAdminEmailRoutes = async (request: Request, path: string) => {
  if (request.method === "GET" && path === "admin/email-message-purposes") {
    await authorizePermission(request, "notifications.email.view");
    const purposes = await rows(
      `SELECT * FROM email_message_purposes WHERE slug IN (${purposePlaceholders}) AND is_deleted = 0 ORDER BY id`,
      purposeKeys,
    );
    return json(purposes.map(emailMessagePurposeView));
  }
  if (path.startsWith("admin/email-message-purposes") && request.method !== "GET") {
    await authorizePermission(request, "notifications.template.edit");
    throw new ApiError(405, "Email purposes are fixed and cannot be created, renamed or deleted");
  }
  if (request.method === "GET" && path === "admin/email-messages") {
    await authorizePermission(request, "notifications.email.view");
    const messages = await rows(
      `SELECT * FROM email_message_templates WHERE message_type IN (${purposePlaceholders})
        ORDER BY CASE message_type WHEN 'general' THEN 1 WHEN 'membership_approved' THEN 2
        WHEN 'membership_rejected' THEN 3 WHEN 'membership_renewal' THEN 4
        WHEN 'membership_deactivated' THEN 5 WHEN 'membership_renewal_completed' THEN 6
        WHEN 'admin_access_invitation' THEN 7 WHEN 'admin_role_access_confirmation' THEN 8 ELSE 99 END`,
      purposeKeys,
    );
    return json(messages.map(emailMessageView));
  }
  if (request.method === "POST" && path === "admin/email-messages") {
    const current = await authorizePermission(request, "notifications.template.edit");
    requirePermission(current, "notifications.flow.control");
    const value = await messagePayload(request);
    if (await firstRow("SELECT id FROM email_message_templates WHERE message_type = ?", [value.messageType])) {
      throw new ApiError(409, "This fixed email setup already exists. Edit it instead.");
    }
    const created = await execute(
      "INSERT INTO email_message_templates(message_type, name, subject, content, sender_email, delay_minutes, renewal_notice_days, renewal_frequency_days, is_active, send_automatically) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [value.messageType, fixedEmailPurposes[value.messageType], value.subject, value.content, value.senderEmail, value.delayMinutes, value.renewalNoticeDays, value.renewalFrequencyDays, value.isActive ? 1 : 0, value.sendAutomatically ? 1 : 0],
    );
    return json(emailMessageView((await firstRow("SELECT * FROM email_message_templates WHERE id = ?", [Number(created.lastInsertRowid)]))!), 201);
  }
  const match = path.match(/^admin\/email-messages\/(\d+)$/);
  if (request.method === "PUT" && match) {
    const current = await authorizePermission(request, "notifications.template.edit");
    const id = Number(match[1]);
    const existing = await firstRow("SELECT * FROM email_message_templates WHERE id = ?", [id]);
    if (!existing) throw new ApiError(404, "Email message not found");
    const value = await messagePayload(request);
    const existingType = stringValue(existing.message_type) as StandardMailFlowId;
    if (!purposeKeys.includes(existingType)) throw new ApiError(422, "This email setup is not a fixed workflow");
    if (value.messageType !== existingType) {
      throw new ApiError(422, "The fixed E-mail workflow type cannot be changed");
    }
    if (
      value.isActive !== Boolean(Number(existing.is_active))
      || value.sendAutomatically !== Boolean(Number(existing.send_automatically))
      || value.delayMinutes !== Number(existing.delay_minutes ?? 0)
      || value.renewalNoticeDays !== Number(existing.renewal_notice_days ?? 30)
      || value.renewalFrequencyDays !== Number(existing.renewal_frequency_days ?? 3)
    ) requirePermission(current, "notifications.flow.control");
    await execute(
      "UPDATE email_message_templates SET name = ?, subject = ?, content = ?, sender_email = ?, delay_minutes = ?, renewal_notice_days = ?, renewal_frequency_days = ?, is_active = ?, send_automatically = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [fixedEmailPurposes[existingType], value.subject, value.content, value.senderEmail, value.delayMinutes, value.renewalNoticeDays, value.renewalFrequencyDays, value.isActive ? 1 : 0, value.sendAutomatically ? 1 : 0, id],
    );
    return json(emailMessageView((await firstRow("SELECT * FROM email_message_templates WHERE id = ?", [id]))!));
  }

  if (request.method === "GET" && path === "admin/email-settings") {
    await authorizePermission(request, "notifications.sender.configure");
    const setting = await firstRow("SELECT * FROM system_email_settings WHERE id = 1");
    return json({
      sender_name: stringValue(setting?.sender_name) || "GNSRL",
      sender_email: stringValue(setting?.sender_email),
      reply_to_email: stringValue(setting?.reply_to_email),
      updated_at: stringValue(setting?.updated_at),
    });
  }

  if (request.method === "PUT" && path === "admin/email-settings") {
    const current = await authorizePermission(request, "notifications.sender.configure");
    const body = await readJson(request);
    const senderName = requiredString(body.sender_name, "Sender name", 2, 120);
    const senderEmail = emailValue(body.sender_email);
    const replyTo = body.reply_to_email ? emailValue(body.reply_to_email) : "";
    await executeAuditedMutation({
      statements: [{
        sql: `UPDATE system_email_settings SET sender_name = ?, sender_email = ?, reply_to_email = ?,
          updated_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1`,
        args: [senderName, senderEmail, replyTo, current.id],
      }],
      user: current,
      request,
      audit: {
        action: "Changed sender setup",
        area: "E-mail",
        summary: `${current.full_name || current.username} changed the system E-mail sender setup.`,
        method: "PUT",
        path,
      },
    });
    return json({ sender_name: senderName, sender_email: senderEmail, reply_to_email: replyTo });
  }
  return undefined;
};
