import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authorizePermission: vi.fn(),
  execute: vi.fn(),
  executeAuditedMutation: vi.fn(),
  firstRow: vi.fn(),
  verifyProvider: vi.fn(),
  safeError: vi.fn(),
  withTransaction: vi.fn(),
}));

vi.mock("../../backend/vercel/security", () => ({
  authorizePermission: mocks.authorizePermission,
}));
vi.mock("../../backend/vercel/database", () => ({
  execute: mocks.execute,
  firstRow: mocks.firstRow,
  withDatabaseTransaction: mocks.withTransaction,
}));
vi.mock("../../backend/vercel/transactionalEvents", () => ({
  executeAuditedMutation: mocks.executeAuditedMutation,
}));
vi.mock("../../backend/vercel/emailDeliveryProvider", () => ({
  verifyConfiguredEmailProvider: mocks.verifyProvider,
  safeProviderVerificationError: mocks.safeError,
}));

import { handleAdminEmailDeliveryRoutes } from "../../backend/vercel/adminEmailDeliveryRoutes";
import {
  configuredEmailDelivery,
  decryptEmailCredential,
  encryptEmailCredential,
} from "../../backend/vercel/emailDeliverySettings";

const actor = {
  id: 7, username: "sa@example.test", full_name: "Primary SA",
  roles: [], permissions: ["notifications.sender.configure"], approval_scopes: [],
  session_id: "session-7", is_super_admin: true, is_master_admin: true,
};

const put = (body: Record<string, unknown>) => new Request("https://example.test/api/admin/email-delivery-settings", {
  method: "PUT",
  headers: { Authorization: "Bearer token", "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const verify = () => new Request("https://example.test/api/admin/email-delivery-settings/verify", {
  method: "POST",
  headers: { Authorization: "Bearer token" },
});

const gmailCandidate = (encrypted: string) => ({
  id: 1, provider: "gmail", smtp_host: "smtp.gmail.com", smtp_port: 587,
  smtp_security: "starttls", smtp_username: "mailbox@gmail.com",
  encrypted_credential: encrypted, verification_status: "unverified",
  verified_at: "", verification_error: "", candidate_fingerprint: "",
  verification_token: "", updated_at: "2026-08-29 12:00:00", updated_by: 7,
});

const activeGmail = (encrypted: string) => ({
  id: 1, provider: "gmail", smtp_host: "smtp.gmail.com", smtp_port: 587,
  smtp_security: "starttls", smtp_username: "active@gmail.com",
  encrypted_credential: encrypted, active_fingerprint: "active-fingerprint",
});

describe("Admin E-mail delivery configuration routes", () => {
  let candidate: Record<string, unknown>;
  let active: Record<string, unknown> | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("EMAIL_CREDENTIAL_ENCRYPTION_KEY", "route-test-email-key-material-1234567890");
    vi.stubEnv("RESEND_API_KEY", "");
    candidate = gmailCandidate(encryptEmailCredential("candidate-password"));
    active = activeGmail(encryptEmailCredential("active-password"));
    mocks.authorizePermission.mockResolvedValue(actor);
    mocks.firstRow.mockImplementation(async (sql: string) => (
      sql.includes("email_delivery_active_settings") ? active : candidate
    ));
    mocks.withTransaction.mockImplementation(async (work: () => Promise<unknown>) => work());
    mocks.safeError.mockReturnValue("SMTP connection or authentication failed (EAUTH)");
    mocks.execute.mockImplementation(async (sql: string, args: readonly unknown[]) => {
      if (sql.includes("UPDATE email_delivery_settings SET verification_status")) {
        candidate = {
          ...candidate,
          verification_status: args[0],
          verified_at: args[0] === "verified" ? "2026-08-29 12:05:00" : candidate.verified_at,
          verification_error: args[2],
          candidate_fingerprint: args[3],
          verification_token: args[4],
          encrypted_credential: args[5] ?? candidate.encrypted_credential,
          updated_at: "2026-08-29 12:05:00",
        };
      }
      return { rowsAffected: 1 };
    });
    mocks.executeAuditedMutation.mockImplementation(async ({ statements }) => {
      for (const statement of statements as Array<{ sql: string; args: readonly unknown[] }>) {
        if (statement.sql.includes("UPDATE email_delivery_settings SET provider")) {
          const args = statement.args;
          candidate = {
            ...candidate,
            provider: args[0], smtp_host: args[1], smtp_port: args[2],
            smtp_security: args[3], smtp_username: args[4], encrypted_credential: args[5],
            candidate_fingerprint: args[6], verification_status: args[7], verified_at: args[8],
            verification_error: args[9], verification_token: args[10], updated_at: "2026-08-29 12:01:00",
          };
        }
        if (statement.sql.includes("INSERT INTO email_delivery_active_settings")) {
          const args = statement.args;
          active = {
            id: 1, provider: args[0], smtp_host: args[1], smtp_port: args[2],
            smtp_security: args[3], smtp_username: args[4], encrypted_credential: args[5],
            active_fingerprint: args[6],
          };
        }
      }
      return [];
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  test("returns the safe candidate and active-provider view with nondelegable permission", async () => {
    const response = await handleAdminEmailDeliveryRoutes(
      new Request("https://example.test/api/admin/email-delivery-settings"),
      "admin/email-delivery-settings",
    );
    const body = await response?.json();

    expect(mocks.authorizePermission).toHaveBeenCalledWith(expect.any(Request), "notifications.sender.configure");
    expect(body).toMatchObject({ provider: "gmail", active_provider: "gmail", has_active_configuration: true });
    expect(JSON.stringify(body)).not.toContain("candidate-password");
    expect(JSON.stringify(body)).not.toContain("encrypted_credential");
  });

  test("rejects blank credentials when none is effective and when switching providers", async () => {
    candidate = {
      ...candidate, provider: "resend", smtp_host: "", smtp_port: 443,
      smtp_security: "tls", smtp_username: "", encrypted_credential: "",
    };
    await expect(handleAdminEmailDeliveryRoutes(put({
      provider: "resend", smtp_host: "", smtp_port: 443,
      security: "tls", username: "", credential: "",
    }), "admin/email-delivery-settings")).rejects.toMatchObject({ status: 422 });

    candidate = gmailCandidate(encryptEmailCredential("candidate-password"));
    await expect(handleAdminEmailDeliveryRoutes(put({
      provider: "outlook", smtp_host: "smtp-mail.outlook.com", smtp_port: 587,
      security: "starttls", username: "mailbox@outlook.com", credential: "",
    }), "admin/email-delivery-settings")).rejects.toMatchObject({ status: 422 });
    expect(mocks.executeAuditedMutation).not.toHaveBeenCalled();
  });

  test("saves a candidate without replacing the active production provider", async () => {
    const response = await handleAdminEmailDeliveryRoutes(put({
      provider: "outlook", smtp_host: "ignored.example.com", smtp_port: 465,
      security: "tls", username: "mailbox@outlook.com", credential: "new-outlook-password",
    }), "admin/email-delivery-settings");
    const body = await response?.json();

    expect(candidate).toMatchObject({
      provider: "outlook", smtp_host: "smtp-mail.outlook.com", smtp_port: 587,
      smtp_security: "starttls", verification_status: "unverified",
    });
    expect(active).toMatchObject({ provider: "gmail", smtp_username: "active@gmail.com" });
    expect(body).toMatchObject({ provider: "outlook", status: "configured", active_provider: "gmail" });
    expect(String(candidate.encrypted_credential)).not.toContain("new-outlook-password");
    const mutation = mocks.executeAuditedMutation.mock.calls[0]?.[0];
    expect(JSON.stringify(mutation.audit)).not.toContain("new-outlook-password");
  });

  test("persists a nonblank Resend key even when it equals the environment fallback", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_same_environment_key");
    candidate = {
      ...candidate, provider: "resend", smtp_host: "", smtp_port: 443,
      smtp_security: "tls", smtp_username: "", encrypted_credential: "",
    };
    await handleAdminEmailDeliveryRoutes(put({
      provider: "resend", smtp_host: "", smtp_port: 443,
      security: "tls", username: "", credential: "re_same_environment_key",
    }), "admin/email-delivery-settings");
    mocks.verifyProvider.mockResolvedValue("resend");
    await handleAdminEmailDeliveryRoutes(verify(), "admin/email-delivery-settings/verify");
    vi.stubEnv("RESEND_API_KEY", "");

    expect(String(candidate.encrypted_credential)).toMatch(/^v2\./);
    expect(decryptEmailCredential(String(candidate.encrypted_credential))).toBe("re_same_environment_key");
    await expect(configuredEmailDelivery()).resolves.toMatchObject({
      provider: "resend", credential: "re_same_environment_key",
    });
  });

  test("leaves the active provider untouched when candidate verification fails", async () => {
    mocks.verifyProvider.mockRejectedValue(new Error("hostile candidate-password response"));
    const response = await handleAdminEmailDeliveryRoutes(verify(), "admin/email-delivery-settings/verify");
    const body = await response?.json();

    expect(mocks.verifyProvider).toHaveBeenCalledWith(expect.objectContaining({
      provider: "gmail", credential: "candidate-password",
    }));
    expect(active).toMatchObject({ smtp_username: "active@gmail.com" });
    expect(body).toMatchObject({ status: "failed", active_provider: "gmail" });
    expect(JSON.stringify(body)).not.toContain("candidate-password");
    expect(JSON.stringify(mocks.executeAuditedMutation.mock.calls)).not.toContain("candidate-password");
  });

  test("promotes only the exact successfully verified candidate snapshot", async () => {
    mocks.verifyProvider.mockResolvedValue("gmail");
    const response = await handleAdminEmailDeliveryRoutes(verify(), "admin/email-delivery-settings/verify");
    const body = await response?.json();

    expect(body).toMatchObject({ status: "verified", active_provider: "gmail", has_active_configuration: true });
    expect(active).toMatchObject({ smtp_username: "mailbox@gmail.com" });
    expect(decryptEmailCredential(String(active?.encrypted_credential))).toBe("candidate-password");
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.stringContaining("candidate_fingerprint = ? AND verification_token = ?"),
      expect.any(Array),
    );
    const promotion = mocks.executeAuditedMutation.mock.calls.at(-1)?.[0];
    expect(promotion.statements).toEqual(expect.arrayContaining([
      expect.objectContaining({
        sql: expect.stringContaining("UPDATE system_email_settings SET sender_email"),
        args: ["mailbox@gmail.com", actor.id],
      }),
      expect.objectContaining({
        sql: expect.stringContaining("UPDATE email_message_templates SET sender_email"),
        args: ["mailbox@gmail.com"],
      }),
      expect.objectContaining({
        sql: expect.stringContaining("UPDATE email_delivery_logs SET sender_email"),
        args: ["mailbox@gmail.com"],
      }),
    ]));
  });

  test("discards a successful but stale verification result without promotion", async () => {
    mocks.verifyProvider.mockResolvedValue("gmail");
    mocks.execute.mockResolvedValueOnce({ rowsAffected: 0 });
    const previousActive = active;
    const response = await handleAdminEmailDeliveryRoutes(verify(), "admin/email-delivery-settings/verify");
    const body = await response?.json();

    expect(active).toBe(previousActive);
    expect(body).toMatchObject({ active_provider: "gmail", detail: expect.stringContaining("changed during verification") });
    const staleAudit = mocks.executeAuditedMutation.mock.calls.at(-1)?.[0];
    expect(staleAudit.audit.action).toBe("Discarded stale delivery verification");
    expect(staleAudit.statements).toEqual([]);
  });
});
