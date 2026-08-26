import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  authorizePermission: vi.fn(),
  execute: vi.fn(),
  firstRow: vi.fn(),
}));

vi.mock("../../backend/vercel/database", () => ({
  execute: mocks.execute,
  executeBatch: vi.fn(),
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
    } as never);
    await handleAdminWorkspaceRoutes(post("admin/account-approvals/5/approve"), "admin/account-approvals/5/approve");
    expect(mocks.execute).toHaveBeenCalledWith(expect.stringContaining("UPDATE admin_users SET password_hash"), ["approved-hash", 11]);
    expect(mocks.execute).toHaveBeenCalledWith(expect.stringContaining("UPDATE admin_sessions SET ended_at"), [11]);
  });

  test("uses the stable password-reset review permission and ends ordinary Admin sessions", async () => {
    mocks.firstRow.mockResolvedValueOnce({
      id: 6, user_id: 12, status: "awaiting_approval", proposed_password_hash: "reset-hash", target_is_super_admin: 0,
    } as never);
    await handleAdminWorkspaceRoutes(post("admin/password-resets/6/approve"), "admin/password-resets/6/approve");

    expect(mocks.authorizePermission).toHaveBeenCalledWith(expect.any(Request), "access.password_reset.review");
    expect(mocks.execute).toHaveBeenCalledWith(expect.stringContaining("UPDATE admin_users SET password_hash"), ["reset-hash", 12]);
    expect(mocks.execute).toHaveBeenCalledWith(expect.stringContaining("UPDATE admin_sessions SET ended_at"), [12]);
  });
});
