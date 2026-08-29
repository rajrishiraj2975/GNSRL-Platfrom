import { createHash, randomUUID } from "node:crypto";
import { firstRow, stringValue } from "./database";
import { ApiError, emailValue, integerValue } from "./http";
import { processEmailDeliveryByKey, processEmailOutboxEvent } from "./emailOutbox";
import { emailDateOnly, isEmailDateVariable } from "./emailTemplateFormatting";
import { executeAuditedMutation } from "./transactionalEvents";
import type { AuthorizedUser } from "./security";

export type EmailTestContext = {
  kind: "contact_route" | "message_template" | "system_sender";
  key: string;
  label: string;
};

export type EmailTestRecipient = {
  id: number;
  full_name: string;
  membership_id: string;
  email: string;
  start_date: string;
  end_date: string;
  mobile: string;
  region: string;
  current_role: string;
  organization: string;
  pathway: string;
  status: "active";
};

type TestEmailInput = {
  request: Request;
  user: AuthorizedUser;
  recipient: EmailTestRecipient;
  requestId?: unknown;
  context: EmailTestContext;
  sender: string;
  subject: string;
  content: string;
  templateId?: number;
  replyTo?: string;
};

const requestIdValue = (value: unknown) => {
  if (value === undefined || value === null || String(value).trim() === "") return randomUUID();
  const requestId = String(value).trim();
  if (requestId.length < 8 || requestId.length > 100 || !/^[a-zA-Z0-9_-]+$/.test(requestId)) {
    throw new ApiError(422, "Test E-mail request ID must use 8 to 100 letters, numbers, underscores or hyphens");
  }
  return requestId;
};

const eventKeyFor = (userId: number, contextKey: string, requestId: string) => {
  const digest = createHash("sha256").update(`${contextKey}:${requestId}`).digest("hex");
  return `email-test:${userId}:${digest}`;
};

const isDuplicateEvent = (error: unknown) => /unique.*outbox_events\.event_key|outbox_events\.event_key.*unique/i
  .test(error instanceof Error ? error.message : String(error));

export const formatSystemSender = (senderName: unknown, senderEmail: unknown) => {
  const email = stringValue(senderEmail as never).trim();
  const name = stringValue(senderName as never).replace(/[<>\r\n]/g, "").trim();
  return name && email ? `${name} <${email}>` : email;
};

const renewalDaysRemaining = (endDate: string) => {
  const end = new Date(`${emailDateOnly(endDate)}T00:00:00Z`);
  if (Number.isNaN(end.valueOf())) return "0";
  return String(Math.max(0, Math.ceil((end.valueOf() - Date.now()) / 86_400_000)));
};

const memberTestValues = (recipient: EmailTestRecipient): Record<string, string> => ({
  full_name: recipient.full_name,
  email: recipient.email,
  registration_email: recipient.email,
  membership_id: recipient.membership_id,
  membership_start_date: emailDateOnly(recipient.start_date),
  membership_end_date: emailDateOnly(recipient.end_date),
  renewal_days_remaining: renewalDaysRemaining(recipient.end_date),
  mobile: recipient.mobile,
  area_of_interest: recipient.pathway || recipient.region,
  description: `Test enquiry details for ${recipient.full_name}.`,
  role_names: recipient.current_role || "Member",
  organization: recipient.organization,
});

const templateTestValue = (
  variable: string,
  recipient: EmailTestRecipient,
  values: Record<string, string>,
) => {
  const memberValue = values[variable];
  if (memberValue) return memberValue;
  if (variable === "link_expiry") return "60 minutes";
  if (isEmailDateVariable(variable)) return emailDateOnly(new Date().toISOString());
  if (variable.includes("email")) return recipient.email;
  if (variable.includes("url") || variable.includes("link")) return "https://example.invalid/gnsrl-test";
  return `[Test ${variable.replaceAll("_", " ")}]`;
};

export const renderTestTemplate = (source: string, recipient: EmailTestRecipient) => {
  const values = memberTestValues(recipient);
  return source.replace(
    /\{([a-z][a-z0-9_]*)\}/g,
    (_placeholder, variable: string) => templateTestValue(variable, recipient, values),
  );
};

export const resolveEmailTestRecipient = async (value: unknown): Promise<EmailTestRecipient> => {
  const memberId = integerValue(value, "Test recipient member", 1, Number.MAX_SAFE_INTEGER);
  const member = await firstRow(
    `SELECT id, full_name, membership_id, email, start_date, end_date, mobile,
        region, current_role, organization, pathway FROM members
      WHERE id = ? AND is_deleted = 0 AND is_active = 1
        AND date(end_date) >= date('now')`,
    [memberId],
  );
  if (!member) throw new ApiError(404, "Select an active Member to receive the test E-mail");
  const email = emailValue(member.email);
  return {
    id: Number(member.id),
    full_name: stringValue(member.full_name),
    membership_id: stringValue(member.membership_id),
    email,
    start_date: stringValue(member.start_date),
    end_date: stringValue(member.end_date),
    mobile: stringValue(member.mobile),
    region: stringValue(member.region),
    current_role: stringValue(member.current_role),
    organization: stringValue(member.organization),
    pathway: stringValue(member.pathway),
    status: "active",
  };
};

export const sendTestEmail = async (input: TestEmailInput) => {
  const requestId = requestIdValue(input.requestId);
  const eventKey = eventKeyFor(input.user.id, `${input.context.kind}:${input.context.key}`, requestId);
  const existing = await firstRow("SELECT id FROM outbox_events WHERE event_key = ?", [eventKey]);
  if (!existing) {
    try {
      await executeAuditedMutation({
        statements: [],
        user: input.user,
        request: input.request,
        audit: {
          action: "Requested test E-mail",
          area: "E-mail",
          summary: `${input.user.full_name || input.user.username} requested a ${input.context.label} test E-mail to ${input.recipient.full_name || input.recipient.email} (${input.recipient.membership_id || `Member #${input.recipient.id}`}) at ${input.recipient.email}.`,
          method: "POST",
          path: new URL(input.request.url).pathname.replace(/^\/api\//, ""),
          targetId: input.context.key,
        },
        outbox: [{
          eventKey,
          eventType: "email.test",
          aggregateType: input.context.kind,
          aggregateId: input.context.key,
          payload: {
            recipient: input.recipient.email,
            sender: input.sender,
            subject: input.subject,
            content: input.content,
            templateId: input.templateId,
            replyTo: input.replyTo ?? "",
          },
        }],
      });
    } catch (error) {
      if (!isDuplicateEvent(error)) throw error;
    }
  }

  await processEmailOutboxEvent(eventKey);
  await processEmailDeliveryByKey(eventKey);
  const delivery = await firstRow(
    "SELECT status, error_message FROM email_delivery_logs WHERE idempotency_key = ?",
    [eventKey],
  );
  const errorMessage = stringValue(delivery?.error_message).trim();
  const status = ["accepted", "sent"].includes(String(delivery?.status))
    ? "accepted"
    : /E-mail provider or (?:sender E-mail|credential) is not configured/i.test(errorMessage)
      ? "not_configured"
      : "failed";
  return {
    status,
    sender: input.sender,
    recipient: input.recipient.email,
    request_id: requestId,
    context: input.context,
    recipient_member: input.recipient,
    ...(status === "accepted" ? { detail: "Accepted by the delivery provider. Inbox placement and final delivery are not guaranteed." } : {}),
    ...(status === "failed" ? { detail: "The delivery provider did not accept the test E-mail. The failed delivery remains available for retry." } : {}),
    ...(status === "not_configured" ? { detail: "Configure the System Sender and E-mail delivery provider before sending a test." } : {}),
  } as const;
};
