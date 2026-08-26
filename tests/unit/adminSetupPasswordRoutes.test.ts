import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../../backend/vercel/database", () => ({
  executeBatch: vi.fn(),
  firstRow: vi.fn(),
  numberValue: (value: unknown) => Number(value ?? 0),
  rows: vi.fn(),
  stringValue: (value: unknown) => String(value ?? ""),
}));
vi.mock("../../backend/vercel/security", () => ({
  hashPassword: vi.fn(() => "secure-password-hash"),
  passwordPolicyError: vi.fn((password: string) => password === "BadPassword" ? "Policy failed" : ""),
}));

import { executeBatch, firstRow, rows } from "../../backend/vercel/database";
import { handleAdminSetupPasswordRoutes } from "../../backend/vercel/adminSetupPasswordRoutes";

const mockedBatch = vi.mocked(executeBatch);
const mockedFirstRow = vi.mocked(firstRow);
const mockedRows = vi.mocked(rows);
const rawToken = "raw-admin-setup-token-1234567890";
const invitation = {
  id: 11,
  user_id: 7,
  username: "member@example.test",
  secondary_email: "",
  full_name: "Member Admin",
  is_super_admin: 0,
  membership_id: "GNSRL-0007",
  expires_at: "2026-08-27T08:00:00.000Z",
};
const sqlOf = (statement: unknown) => typeof statement === "string"
  ? statement
  : String((statement as { sql?: unknown }).sql ?? "");
const argsOf = (statement: unknown) => (statement as { args?: unknown[] }).args ?? [];

const postRequest = (password = "Secure!1234") => new Request(
  "http://localhost/api/auth/admin-setup-password",
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: rawToken, password, confirmation: password }),
  },
);

describe("Admin invitation password setup route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("validates an unused invitation without exposing its hash", async () => {
    mockedFirstRow.mockResolvedValueOnce(invitation as never);
    const response = await handleAdminSetupPasswordRoutes(
      new Request(`http://localhost/api/auth/admin-setup-password?token=${rawToken}`),
      "auth/setup-password",
    );
    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({
      status: "valid",
      full_name: "Member Admin",
      registration_email: "member@example.test",
      membership_id: "GNSRL-0007",
    });
  });

  test("accepts once and commits activation, session termination, Audit and confirmation mail together", async () => {
    mockedFirstRow
      .mockResolvedValueOnce(invitation as never)
      .mockResolvedValueOnce({ reply_to_email: "support@example.test" } as never);
    mockedRows.mockResolvedValueOnce([{
      name: "Membership Approver",
      permissions_json: JSON.stringify(["membership.member.edit"]),
      approval_scopes_json: JSON.stringify(["membership"]),
    }] as never);
    mockedBatch.mockResolvedValueOnce([{ rowsAffected: 1 }] as never);

    const response = await handleAdminSetupPasswordRoutes(postRequest(), "auth/setup-password");
    expect(response?.status).toBe(200);
    const statements = mockedBatch.mock.calls[0][0];
    expect(statements).toHaveLength(5);
    expect(sqlOf(statements[0])).toContain("status = 'accepted'");
    expect(sqlOf(statements[1])).toContain("force_password_change = 0");
    expect(sqlOf(statements[2])).toContain("UPDATE admin_sessions");
    expect(sqlOf(statements[3])).toContain("INSERT INTO admin_audit_logs");
    expect(sqlOf(statements[4])).toContain("INSERT OR IGNORE INTO outbox_events");
    const outboxPayload = JSON.parse(String(argsOf(statements[4])[2]));
    expect(outboxPayload).toMatchObject({
      messageType: "admin_role_access_confirmation",
      recipient: "member@example.test",
    });
  });

  test("activates an invited Second SA with the protected access summary even without an ordinary role", async () => {
    mockedFirstRow
      .mockResolvedValueOnce({ ...invitation, is_super_admin: 1, sa_slot: "secondary", secondary_email: "alias@example.test" } as never)
      .mockResolvedValueOnce({ sender_email: "sender@example.test" } as never);
    mockedRows.mockResolvedValueOnce([] as never);
    mockedBatch.mockResolvedValueOnce([{ rowsAffected: 1 }] as never);

    await handleAdminSetupPasswordRoutes(postRequest(), "auth/setup-password");
    const statements = mockedBatch.mock.calls[0][0];
    const outboxPayload = JSON.parse(String(argsOf(statements[4])[2]));
    expect(outboxPayload.values).toMatchObject({
      admin_level: "Second Super Admin",
      role_names: "No ordinary roles assigned",
      permission_list: "Complete Super Admin operational access",
      approval_scope_list: "All Super Admin approval areas",
    });
    expect(outboxPayload.values.login_email_guidance).toContain("alias@example.test");
  });

  test("reports a race-lost or reused invitation as gone", async () => {
    mockedFirstRow
      .mockResolvedValueOnce(invitation as never)
      .mockResolvedValueOnce({ sender_email: "sender@example.test" } as never);
    mockedRows.mockResolvedValueOnce([{ name: "Admin", permissions_json: "[]", approval_scopes_json: "[]" }] as never);
    mockedBatch.mockResolvedValueOnce([{ rowsAffected: 0 }] as never);

    await expect(handleAdminSetupPasswordRoutes(postRequest(), "auth/setup-password"))
      .rejects.toMatchObject({ status: 410 });
  });

  test("rejects password-policy failures before reading an invitation", async () => {
    await expect(handleAdminSetupPasswordRoutes(postRequest("BadPassword"), "auth/setup-password"))
      .rejects.toMatchObject({ status: 422, message: "Policy failed" });
    expect(mockedFirstRow).not.toHaveBeenCalled();
    expect(mockedBatch).not.toHaveBeenCalled();
  });
});
