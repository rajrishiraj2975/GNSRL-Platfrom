import { execute, firstRow, rows, stringValue } from "./database";
import { ApiError, booleanValue, emailValue, integerValue, json, optionalString, readJson, requiredString } from "./http";
import { authorizePermission, requirePermission } from "./security";
import { processEmailDeliveries, processEmailOutbox, queueEmailWorkflow } from "./emailOutbox";
import {
  adminOnboardingMailFlowIds,
  adminSecurityMailFlowIds,
  configurableMailFlowIds,
  mailFlowById,
  missingRequiredTemplateVariables,
  resolveMailFlowControl,
  type StandardMailFlowId,
} from "./modules/membership/mailFlowCatalog";
import { executeAuditedMutation } from "./transactionalEvents";
import { formatSystemSender, renderTestTemplate, resolveEmailTestRecipient, sendTestEmail } from "./emailTestService";

const purposeKeys = [...configurableMailFlowIds, ...adminOnboardingMailFlowIds, ...adminSecurityMailFlowIds];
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
  resolved_sender_email: stringValue(row.resolved_sender_email as never) || stringValue(row.sender_email as never),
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
    delayMinutes: messageType === "membership_renewal"
      || messageType === "membership_deactivated"
      || flow.control === "mandatory_automatic"
      ? 0
      : integerValue(body.delay_minutes, "Delay in minutes", 0, 600, 0),
    renewalNoticeDays,
    renewalFrequencyDays,
    isActive: control.isActive,
    sendAutomatically: control.sendAutomatically,
  };
};

export const processDueEmailDeliveries = async () => {
  await processMembershipRenewalReminders();
  const materialized = await processEmailOutbox();
  const accepted = await processEmailDeliveries();
  return { materialized, accepted };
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
  if (request.method === "GET" && path === "admin/email-test-sender") {
    await authorizePermission(request, "notifications.email.test_send");
    const setting = await firstRow("SELECT sender_name, sender_email FROM system_email_settings WHERE id = 1");
    const senderName = stringValue(setting?.sender_name) || "GNSRL";
    const senderEmail = stringValue(setting?.sender_email);
    return json({
      sender_name: senderName,
      sender_email: senderEmail,
      formatted_sender: formatSystemSender(senderName, senderEmail),
    });
  }

  if (request.method === "GET" && path === "admin/email-test-recipients") {
    await authorizePermission(request, "notifications.email.test_send");
    const url = new URL(request.url);
    const query = optionalString(url.searchParams.get("q"), 100).trim().toLowerCase();
    const rawLimit = url.searchParams.get("limit");
    const rawOffset = url.searchParams.get("offset");
    const limit = integerValue(rawLimit === null ? undefined : Number(rawLimit), "Result limit", 1, 50, 20);
    const offset = integerValue(rawOffset === null ? undefined : Number(rawOffset), "Result offset", 0, 10_000, 0);
    const pattern = `%${query.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_")}%`;
    const values = await rows(
      `SELECT id, full_name, membership_id, email FROM members
       WHERE is_deleted = 0 AND is_active = 1 AND date(end_date) >= date('now')
       AND TRIM(email) != '' AND email LIKE '%_@_%._%'
       AND (? = '' OR LOWER(COALESCE(full_name, '')) LIKE ? ESCAPE '\\'
         OR LOWER(COALESCE(membership_id, '')) LIKE ? ESCAPE '\\'
         OR LOWER(email) LIKE ? ESCAPE '\\')
       ORDER BY LOWER(COALESCE(full_name, '')), id LIMIT ? OFFSET ?`,
      [query, pattern, pattern, pattern, limit + 1, offset],
    );
    const valid = values.filter((member) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(stringValue(member.email)));
    return json({
      items: valid.slice(0, limit).map((member) => ({
        id: Number(member.id),
        full_name: stringValue(member.full_name),
        membership_id: stringValue(member.membership_id),
        email: stringValue(member.email).trim().toLowerCase(),
        status: "active",
      })),
      limit,
      offset,
      has_more: valid.length > limit,
    });
  }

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
      `SELECT templates.*,
        COALESCE(NULLIF(TRIM(settings.sender_email), ''), templates.sender_email) AS resolved_sender_email
        FROM email_message_templates AS templates
        LEFT JOIN system_email_settings AS settings ON settings.id = 1
        WHERE templates.message_type IN (${purposePlaceholders})
        ORDER BY CASE message_type WHEN 'general' THEN 1 WHEN 'membership_approved' THEN 2
        WHEN 'membership_rejected' THEN 3 WHEN 'membership_renewal' THEN 4
        WHEN 'membership_deactivated' THEN 5 WHEN 'membership_renewal_completed' THEN 6
        WHEN 'admin_access_invitation' THEN 7 WHEN 'admin_role_access_confirmation' THEN 8
        WHEN 'admin_password_reset' THEN 9 WHEN 'admin_password_changed' THEN 10 ELSE 99 END`,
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
  const testMatch = path.match(/^admin\/email-messages\/(\d+)\/test$/);
  if (request.method === "POST" && testMatch) {
    const current = await authorizePermission(request, "notifications.email.test_send");
    const body = await readJson(request);
    const recipient = await resolveEmailTestRecipient(body.member_id);
    const template = await firstRow(
      `SELECT templates.*, settings.sender_name AS system_sender_name,
        settings.sender_email AS system_sender, settings.reply_to_email AS system_reply_to
       FROM email_message_templates AS templates
       LEFT JOIN system_email_settings AS settings ON settings.id = 1
       WHERE templates.id = ?`,
      [Number(testMatch[1])],
    );
    if (!template || !purposeKeys.includes(stringValue(template.message_type) as StandardMailFlowId)) {
      throw new ApiError(404, "Fixed E-mail message not found");
    }
    const senderEmail = stringValue(template.system_sender) || stringValue(template.sender_email);
    const label = fixedEmailPurposes[stringValue(template.message_type) as StandardMailFlowId];
    return json(await sendTestEmail({
      request,
      user: current,
      recipient,
      requestId: body.request_id,
      context: { kind: "message_template", key: String(template.id), label },
      sender: formatSystemSender(template.system_sender_name, senderEmail),
      subject: `Test mail: ${renderTestTemplate(stringValue(template.subject), recipient)}`,
      content: renderTestTemplate(stringValue(template.content), recipient),
      templateId: Number(template.id),
      replyTo: stringValue(template.system_reply_to),
    }));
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
    const senderEmail = stringValue(setting?.sender_email);
    return json({
      sender_name: stringValue(setting?.sender_name) || "GNSRL",
      sender_email: senderEmail,
      sender_email_locked: Boolean(senderEmail.trim()),
      reply_to_email: stringValue(setting?.reply_to_email),
      updated_at: stringValue(setting?.updated_at),
    });
  }

  if (request.method === "POST" && path === "admin/email-settings/test") {
    const current = await authorizePermission(request, "notifications.email.test_send");
    requirePermission(current, "notifications.sender.configure");
    const body = await readJson(request);
    const recipient = await resolveEmailTestRecipient(body.member_id);
    const setting = await firstRow("SELECT * FROM system_email_settings WHERE id = 1");
    return json(await sendTestEmail({
      request,
      user: current,
      recipient,
      requestId: body.request_id,
      context: { kind: "system_sender", key: "system", label: "System Sender" },
      sender: formatSystemSender(setting?.sender_name, setting?.sender_email),
      subject: "Test mail: GNSRL System Sender",
      content: renderTestTemplate(
        `Dear {full_name},\n\nThis message confirms that the saved GNSRL System Sender can reach your registered mailbox through the configured delivery provider.\n\nMembership ID: {membership_id}\nRegistration E-mail: {registration_email}\nMembership start date: {membership_start_date}\nMembership end date: {membership_end_date}\n\nGNSRL Administration`,
        recipient,
      ),
      replyTo: stringValue(setting?.reply_to_email),
    }));
  }

  if (request.method === "PUT" && path === "admin/email-settings") {
    const current = await authorizePermission(request, "notifications.sender.configure");
    const body = await readJson(request);
    const senderName = requiredString(body.sender_name, "Sender name", 2, 120);
    const requestedSenderEmail = emailValue(body.sender_email);
    const existing = await firstRow("SELECT sender_email FROM system_email_settings WHERE id = 1");
    const lockedSenderEmail = stringValue(existing?.sender_email).trim();
    if (lockedSenderEmail && lockedSenderEmail.toLowerCase() !== requestedSenderEmail.toLowerCase()) {
      throw new ApiError(409, "The verified System Sender E-mail is locked and cannot be replaced");
    }
    const senderEmail = lockedSenderEmail || requestedSenderEmail;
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
    return json({ sender_name: senderName, sender_email: senderEmail, sender_email_locked: true, reply_to_email: replyTo });
  }
  return undefined;
};
