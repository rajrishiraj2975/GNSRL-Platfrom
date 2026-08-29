import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authorizePermission: vi.fn(),
  verifyProvider: vi.fn(),
}));

vi.mock("../../backend/vercel/security", () => ({
  authorizePermission: mocks.authorizePermission,
}));
vi.mock("../../backend/vercel/emailDeliveryProvider", () => ({
  verifyConfiguredEmailProvider: mocks.verifyProvider,
  safeProviderVerificationError: () => "SMTP connection or authentication failed (EAUTH)",
}));

import { handleAdminEmailDeliveryRoutes } from "../../backend/vercel/adminEmailDeliveryRoutes";
import {
  configuredEmailDelivery,
  decryptEmailCredential,
} from "../../backend/vercel/emailDeliverySettings";
import * as database from "../../backend/vercel/database";

const temporaryDirectories: string[] = [];
const actor = {
  id: 1, username: "sa@example.test", full_name: "Primary SA",
  roles: [], permissions: ["notifications.sender.configure"], approval_scopes: [],
  session_id: "session-1", is_super_admin: true, is_master_admin: true,
};

const put = (body: Record<string, unknown>) => new Request("https://example.test/api/admin/email-delivery-settings", {
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const verify = () => new Request("https://example.test/api/admin/email-delivery-settings/verify", { method: "POST" });

afterEach(async () => {
  database.getDatabase().close();
  vi.unstubAllEnvs();
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("verified E-mail delivery activation", () => {
  test("promotes only a verified exact candidate and keeps the last active provider on failure or race", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gnsrl-email-activation-"));
    temporaryDirectories.push(directory);
    vi.stubEnv("GNSRL_LOCAL_DATABASE_URL", `file:${join(directory, "database.db")}`);
    vi.stubEnv("EMAIL_CREDENTIAL_ENCRYPTION_KEY", "integration-email-key-material-1234567890");
    vi.stubEnv("RESEND_API_KEY", "");
    mocks.authorizePermission.mockResolvedValue(actor);
    mocks.verifyProvider.mockResolvedValue("gmail");
    await database.prepareDatabase();

    await database.execute(
      "UPDATE system_email_settings SET sender_email = 'namrata@gnsrl.com' WHERE id = 1",
    );
    await database.execute(
      "UPDATE email_message_templates SET sender_email = 'namrata@gnsrl.com'",
    );
    await database.execute(
      `INSERT INTO email_delivery_logs(recipient, sender_email, subject, content, status)
       VALUES ('queued@example.test', 'namrata@gnsrl.com', 'Queued', 'Queued body', 'queued')`,
    );
    await database.execute(
      `INSERT INTO email_delivery_logs(recipient, sender_email, subject, content, status)
       VALUES ('accepted@example.test', 'namrata@gnsrl.com', 'Accepted', 'Accepted body', 'accepted')`,
    );

    await handleAdminEmailDeliveryRoutes(put({
      provider: "gmail", smtp_host: "smtp.gmail.com", smtp_port: 587,
      security: "starttls", username: "mailbox@gmail.com", credential: "gmail-app-password",
    }), "admin/email-delivery-settings");
    expect(await database.firstRow("SELECT id FROM email_delivery_active_settings WHERE id = 1"))
      .toBeUndefined();

    const promoted = await handleAdminEmailDeliveryRoutes(verify(), "admin/email-delivery-settings/verify");
    expect(await promoted?.json()).toMatchObject({
      provider: "gmail", status: "verified", active_provider: "gmail", has_active_configuration: true,
    });
    const activeGmail = (await database.firstRow("SELECT * FROM email_delivery_active_settings WHERE id = 1"))!;
    expect(decryptEmailCredential(String(activeGmail.encrypted_credential))).toBe("gmail-app-password");
    await expect(configuredEmailDelivery()).resolves.toMatchObject({
      provider: "gmail", username: "mailbox@gmail.com", credential: "gmail-app-password",
    });
    expect(await database.firstRow("SELECT sender_email FROM system_email_settings WHERE id = 1"))
      .toMatchObject({ sender_email: "mailbox@gmail.com" });
    expect(Number((await database.firstRow(
      "SELECT COUNT(*) AS count FROM email_message_templates WHERE sender_email = 'mailbox@gmail.com'",
    ))?.count)).toBeGreaterThan(0);
    expect(await database.firstRow(
      "SELECT sender_email FROM email_delivery_logs WHERE recipient = 'queued@example.test'",
    )).toMatchObject({ sender_email: "mailbox@gmail.com" });
    expect(await database.firstRow(
      "SELECT sender_email FROM email_delivery_logs WHERE recipient = 'accepted@example.test'",
    )).toMatchObject({ sender_email: "namrata@gnsrl.com" });

    await handleAdminEmailDeliveryRoutes(put({
      provider: "outlook", smtp_host: "smtp-mail.outlook.com", smtp_port: 587,
      security: "starttls", username: "mailbox@outlook.com", credential: "bad-outlook-password",
    }), "admin/email-delivery-settings");
    mocks.verifyProvider.mockRejectedValueOnce(new Error("hostile bad-outlook-password response"));
    const failed = await handleAdminEmailDeliveryRoutes(verify(), "admin/email-delivery-settings/verify");
    expect(await failed?.json()).toMatchObject({ status: "failed", active_provider: "gmail" });
    expect(await database.firstRow("SELECT provider, smtp_username FROM email_delivery_active_settings WHERE id = 1"))
      .toMatchObject({ provider: "gmail", smtp_username: "mailbox@gmail.com" });
    expect(await database.firstRow("SELECT sender_email FROM system_email_settings WHERE id = 1"))
      .toMatchObject({ sender_email: "mailbox@gmail.com" });

    mocks.verifyProvider.mockImplementationOnce(async () => {
      await database.execute(
        "UPDATE email_delivery_settings SET smtp_username = 'concurrent@outlook.com', updated_at = datetime('now', '+1 second') WHERE id = 1",
      );
      return "outlook";
    });
    const stale = await handleAdminEmailDeliveryRoutes(verify(), "admin/email-delivery-settings/verify");
    expect(await stale?.json()).toMatchObject({
      active_provider: "gmail", detail: expect.stringContaining("changed during verification"),
    });
    expect(await database.firstRow("SELECT provider FROM email_delivery_active_settings WHERE id = 1"))
      .toMatchObject({ provider: "gmail" });
    expect(await database.firstRow("SELECT sender_email FROM system_email_settings WHERE id = 1"))
      .toMatchObject({ sender_email: "mailbox@gmail.com" });
    expect(Number((await database.firstRow(
      "SELECT COUNT(*) AS count FROM admin_audit_logs WHERE area = 'E-mail Delivery'",
    ))?.count)).toBeGreaterThanOrEqual(5);
  }, 30_000);
});
