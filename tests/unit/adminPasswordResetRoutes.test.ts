import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../../backend/vercel/database", () => ({
  execute: vi.fn(),
  executeBatch: vi.fn(),
  firstRow: vi.fn(),
  numberValue: (value: unknown) => Number(value ?? 0),
  rows: vi.fn(),
  stringValue: (value: unknown) => String(value ?? ""),
}));

vi.mock("../../backend/vercel/security", () => ({
  authorize: vi.fn(),
  hashPassword: vi.fn(() => "new-password-hash"),
  passwordPolicyError: vi.fn(() => ""),
  verifyPassword: vi.fn(),
}));

import { executeBatch, firstRow } from "../../backend/vercel/database";
import { handleAdminWorkspaceRoutes } from "../../backend/vercel/adminWorkspaceRoutes";

const mockedBatch = vi.mocked(executeBatch);
const mockedFirstRow = vi.mocked(firstRow);
type SqlStatement = { sql: string; args?: unknown[] };
const statementsFromBatch = () => mockedBatch.mock.calls[0][0] as SqlStatement[];
const user = { id: 7, username: "primary@example.test", secondary_email: "alias@example.test", full_name: "Admin User", is_active: 1 };
const reset = { id: 19, user_id: 7, username: user.username, full_name: user.full_name, status: "requested" };

const request = (path: string, body: Record<string, unknown>) => new Request(`https://admin.gnsrl.test/api/${path}`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-GNSRL-Timezone": "Asia/Kolkata" },
  body: JSON.stringify(body),
});

describe("Admin password recovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedBatch.mockResolvedValue([] as never);
  });

  test("creates the reset token and password-reset E-mail event atomically", async () => {
    mockedFirstRow.mockResolvedValueOnce(user as never);
    await handleAdminWorkspaceRoutes(request("auth/forgot-password", { username: user.secondary_email }), "auth/forgot-password");

    expect(mockedBatch).toHaveBeenCalledOnce();
    const statements = statementsFromBatch();
    expect(statements).toHaveLength(4);
    expect(statements[0].sql).toContain("status = 'expired'");
    expect(statements[1].sql).toContain("INSERT INTO password_reset_requests");
    expect(String(statements[1].args?.[1])).toMatch(/^[a-f0-9]{64}$/);
    expect(statements[2].sql).toContain("INSERT INTO outbox_events");
    expect(JSON.parse(String(statements[2].args?.[4]))).toMatchObject({
      messageType: "admin_password_reset",
      recipient: user.username,
    });
    expect(statements[3].sql).toContain("INSERT INTO admin_audit_logs");
    expect(statements[3].args).toEqual(expect.arrayContaining([
      "Password reset requested",
      "Authentication",
      "auth/forgot-password",
      "Asia/Kolkata",
    ]));
  });

  test("claims the token before changing the password and writes session termination, Audit and notification in one batch", async () => {
    mockedFirstRow.mockResolvedValueOnce(reset as never);
    mockedBatch.mockResolvedValueOnce([{ rowsAffected: 1 }] as never);

    const response = await handleAdminWorkspaceRoutes(request("auth/reset-password", {
      token: "secure-reset-token-1234567890",
      password: "Strong!1234",
    }), "auth/reset-password");

    expect(response?.status).toBe(200);
    const statements = statementsFromBatch();
    expect(statements).toHaveLength(5);
    expect(statements[0].sql).toContain("status = 'completed'");
    expect(statements[0].sql).toContain("status = 'requested'");
    expect(statements[1].sql).toContain("UPDATE admin_users SET password_hash = ?, force_password_change = 0");
    expect(statements[2].sql).toContain("UPDATE admin_sessions SET ended_at");
    expect(statements[3].sql).toContain("INSERT INTO admin_audit_logs");
    expect(statements[4].sql).toContain("INSERT OR IGNORE INTO outbox_events");
    expect(JSON.parse(String(statements[4].args?.[4]))).toMatchObject({
      messageType: "admin_password_changed",
      recipient: user.username,
    });
    const marker = statements[0].args?.[0];
    expect(String(marker)).toMatch(/^accepted:[a-f0-9]{32}$/);
    expect(statements.slice(1).every((statement) => statement.args?.includes(marker))).toBe(true);
  });

  test("only one of two concurrent uses can report success", async () => {
    mockedFirstRow.mockResolvedValue(reset as never);
    mockedBatch
      .mockResolvedValueOnce([{ rowsAffected: 1 }] as never)
      .mockResolvedValueOnce([{ rowsAffected: 0 }] as never);
    const createRequest = () => request("auth/reset-password", {
      token: "secure-reset-token-1234567890",
      password: "Strong!1234",
    });

    const results = await Promise.allSettled([
      handleAdminWorkspaceRoutes(createRequest(), "auth/reset-password"),
      handleAdminWorkspaceRoutes(createRequest(), "auth/reset-password"),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((result) => result.status === "rejected");
    expect(rejected).toMatchObject({ reason: { status: 410 } });
  });
});
