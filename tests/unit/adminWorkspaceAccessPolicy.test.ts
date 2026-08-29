import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  authorizePermission: vi.fn(),
  execute: vi.fn(),
  executeBatch: vi.fn(),
  firstRow: vi.fn(),
}));

vi.mock("../../backend/vercel/database", () => ({
  execute: mocks.execute,
  executeBatch: mocks.executeBatch,
  firstRow: mocks.firstRow,
  numberValue: (value: unknown) => Number(value ?? 0),
  rows: vi.fn(),
  stringValue: (value: unknown) => String(value ?? ""),
}));

vi.mock("../../backend/vercel/security", () => ({
  authorize: mocks.authorize,
  authorizePermission: mocks.authorizePermission,
  hashPassword: vi.fn(() => "new-password-hash"),
  passwordPolicyError: vi.fn(() => ""),
  verifyPassword: vi.fn(() => true),
}));

import { handleAdminWorkspaceRoutes } from "../../backend/vercel/adminWorkspaceRoutes";

const actor = {
  id: 1,
  username: "reviewer@example.test",
  full_name: "Access Reviewer",
  is_super_admin: true,
  is_master_admin: true,
  permissions: [],
};

const post = (path: string, body: Record<string, unknown> = {}) => new Request(`http://localhost/api/${path}`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer token" },
  body: JSON.stringify(body),
});

describe("workspace protected-account access policy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authorize.mockResolvedValue(actor as never);
    mocks.authorizePermission.mockResolvedValue(actor as never);
    mocks.execute.mockResolvedValue({ rowsAffected: 1 } as never);
    mocks.executeBatch.mockResolvedValue([{ rowsAffected: 1 }] as never);
  });

  test("routes every Super Admin password change through Protected Access", async () => {
    await expect(handleAdminWorkspaceRoutes(post("admin/profile/change-request", {
      change_type: "password",
      current_password: "Current!1234",
      value: "NewPass!1234",
    }), "admin/profile/change-request")).rejects.toMatchObject({ status: 403, message: expect.stringContaining("Protected Access") });
    expect(mocks.execute).not.toHaveBeenCalled();
  });

  test("uses the stable account-review permission and rejects legacy E-mail approvals", async () => {
    mocks.firstRow.mockResolvedValueOnce({
      id: 3, user_id: 9, status: "awaiting_approval", change_type: "email",
      proposed_value: "new@example.test", target_is_super_admin: 0,
    } as never);

    await expect(handleAdminWorkspaceRoutes(post("admin/account-approvals/3/approve"), "admin/account-approvals/3/approve"))
      .rejects.toMatchObject({ status: 409, message: expect.stringContaining("Legacy E-mail") });
    expect(mocks.authorizePermission).toHaveBeenCalledWith(expect.any(Request), "access.account_change.review");
    expect(mocks.execute).not.toHaveBeenCalled();
  });

  test("rejects Super Admin legacy approvals and ends sessions after an ordinary Admin password approval", async () => {
    mocks.firstRow.mockResolvedValueOnce({
      id: 4, user_id: 10, status: "awaiting_approval", change_type: "password",
      proposed_secret_hash: "approved-hash", target_is_super_admin: 1,
    } as never);
    await expect(handleAdminWorkspaceRoutes(post("admin/account-approvals/4/approve"), "admin/account-approvals/4/approve"))
      .rejects.toMatchObject({ status: 409, message: expect.stringContaining("Protected Access") });

    mocks.firstRow.mockResolvedValueOnce({
      id: 5, user_id: 11, status: "awaiting_approval", change_type: "password",
      proposed_secret_hash: "approved-hash", target_is_super_admin: 0,
      username: "ordinary@example.test", full_name: "Ordinary Admin",
    } as never);
    await handleAdminWorkspaceRoutes(post("admin/account-approvals/5/approve"), "admin/account-approvals/5/approve");
    const statements = mocks.executeBatch.mock.calls.at(-1)?.[0] as Array<{ sql: string; args: unknown[] }>;
    expect(statements.some(({ sql }) => sql.includes("UPDATE admin_users SET password_hash"))).toBe(true);
    expect(statements.some(({ sql }) => sql.includes("UPDATE admin_sessions SET ended_at"))).toBe(true);
    expect(statements.some(({ sql }) => sql.includes("INSERT OR IGNORE INTO outbox_events"))).toBe(true);
    expect(statements.some(({ sql }) => sql.includes("INSERT INTO admin_audit_logs"))).toBe(true);
    const outbox = statements.find(({ sql }) => sql.includes("INSERT OR IGNORE INTO outbox_events"));
    expect(JSON.parse(String(outbox?.args[4]))).toMatchObject({
      messageType: "admin_password_changed", recipient: "ordinary@example.test",
    });
  });

  test("uses the stable password-reset review permission and ends ordinary Admin sessions", async () => {
    mocks.firstRow.mockResolvedValueOnce({
      id: 6, user_id: 12, status: "awaiting_approval", proposed_password_hash: "reset-hash", target_is_super_admin: 0,
      username: "reset@example.test", full_name: "Reset Admin",
    } as never);
    await handleAdminWorkspaceRoutes(post("admin/password-resets/6/approve"), "admin/password-resets/6/approve");

    expect(mocks.authorizePermission).toHaveBeenCalledWith(expect.any(Request), "access.password_reset.review");
    const statements = mocks.executeBatch.mock.calls.at(-1)?.[0] as Array<{ sql: string; args: unknown[] }>;
    expect(statements.some(({ sql }) => sql.includes("UPDATE admin_users SET password_hash"))).toBe(true);
    expect(statements.some(({ sql }) => sql.includes("UPDATE admin_sessions SET ended_at"))).toBe(true);
    expect(statements.some(({ sql }) => sql.includes("INSERT OR IGNORE INTO outbox_events"))).toBe(true);
    expect(statements.some(({ sql }) => sql.includes("INSERT INTO admin_audit_logs"))).toBe(true);
    const outbox = statements.find(({ sql }) => sql.includes("INSERT OR IGNORE INTO outbox_events"));
    expect(JSON.parse(String(outbox?.args[4]))).toMatchObject({
      messageType: "admin_password_changed", recipient: "reset@example.test",
    });
  });

  test("fails a concurrent password approval whose guarded awaiting-status claim lost", async () => {
    mocks.firstRow.mockResolvedValueOnce({
      id: 8, user_id: 18, status: "awaiting_approval", change_type: "password",
      proposed_secret_hash: "approved-hash", target_is_super_admin: 0,
      username: "race@example.test", full_name: "Approval Race",
    } as never);
    mocks.executeBatch.mockResolvedValueOnce([{ rowsAffected: 0 }] as never);

    await expect(handleAdminWorkspaceRoutes(
      post("admin/account-approvals/8/approve"),
      "admin/account-approvals/8/approve",
    )).rejects.toMatchObject({ status: 409 });
    const statements = mocks.executeBatch.mock.calls.at(-1)?.[0] as Array<{ sql: string }>;
    expect(statements[0]?.sql).toContain("status = 'awaiting_approval'");
    expect(statements.some(({ sql }) => sql.includes("reviewed_at = ?") && sql.includes("reviewed_by = ?"))).toBe(true);
  });

  test("records a guarded rejection without changing the password or queuing mail", async () => {
    mocks.firstRow.mockResolvedValueOnce({
      id: 9, user_id: 19, status: "awaiting_approval", change_type: "password",
      proposed_secret_hash: "rejected-hash", target_is_super_admin: 0,
      username: "rejected@example.test", full_name: "Rejected Change",
    } as never);
    await handleAdminWorkspaceRoutes(
      post("admin/account-approvals/9/reject"),
      "admin/account-approvals/9/reject",
    );
    const statements = mocks.executeBatch.mock.calls.at(-1)?.[0] as Array<{ sql: string }>;
    expect(statements.some(({ sql }) => sql.includes("UPDATE admin_users SET password_hash"))).toBe(false);
    expect(statements.some(({ sql }) => sql.includes("INSERT OR IGNORE INTO outbox_events"))).toBe(false);
    expect(statements.some(({ sql }) => sql.includes("INSERT INTO admin_audit_logs"))).toBe(true);
  });
});
