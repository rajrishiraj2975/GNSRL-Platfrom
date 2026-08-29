import { firstRow, stringValue } from "./database";
import type { OutboxEvent } from "./transactionalEvents";

export const passwordChangedMail = async ({
  userId,
  username,
  fullName,
  request,
  eventKey,
  changedAt = new Date().toISOString(),
}: {
  userId: number;
  username: string;
  fullName: string;
  request: Request;
  eventKey?: string;
  changedAt?: string;
}): Promise<OutboxEvent> => {
  const setting = await firstRow("SELECT sender_email, reply_to_email FROM system_email_settings WHERE id = 1");
  const baseUrl = (process.env.PUBLIC_SITE_URL || new URL(request.url).origin).replace(/\/$/, "");
  return {
    eventKey,
    eventType: "email.workflow",
    aggregateType: "admin_password",
    aggregateId: userId,
    payload: {
      messageType: "admin_password_changed",
      recipient: username,
      values: {
        full_name: fullName || username,
        password_changed_at: changedAt,
        session_status: "All active Admin sessions were ended. Sign in again with the new password.",
        admin_login_url: `${baseUrl}/admin`,
        support_email: stringValue(setting?.reply_to_email) || stringValue(setting?.sender_email) || username,
      },
    },
  };
};
