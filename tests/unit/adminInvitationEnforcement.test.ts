import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../../backend/vercel/database", () => ({
  execute: vi.fn(),
  firstRow: vi.fn(),
  rows: vi.fn(),
}));
vi.mock("../../backend/vercel/security", () => ({
  authorizePermission: vi.fn(),
  hashPassword: vi.fn(() => "generated-placeholder-hash"),
}));
vi.mock("../../backend/vercel/serializers", () => ({
  roleView: vi.fn((value: unknown) => value),
  userView: vi.fn(async (value: unknown) => value),
}));
vi.mock("../../backend/vercel/modules/adminAccess/adminOnboardingService", () => ({
  assignAdminRolesWithOnboarding: vi.fn(),
}));

import { execute, firstRow } from "../../backend/vercel/database";
import { authorizePermission, hashPassword } from "../../backend/vercel/security";
import { handleAdminUserRoutes } from "../../backend/vercel/adminUserRoutes";

const mockedExecute = vi.mocked(execute);
const mockedFirstRow = vi.mocked(firstRow);
const mockedAuthorize = vi.mocked(authorizePermission);
const mockedHashPassword = vi.mocked(hashPassword);

describe("invitation-only Admin account creation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedAuthorize.mockResolvedValue({
      id: 1,
      username: "sa@example.test",
      full_name: "Primary SA",
      roles: ["Master Admin"],
      permissions: [],
      approval_scopes: [],
      session_id: "session-1",
      is_super_admin: true,
      is_master_admin: true,
    });
  });

  test("ignores a supplied raw password and creates only an inactive revoked shell", async () => {
    mockedFirstRow
      .mockResolvedValueOnce(undefined as never)
      .mockResolvedValueOnce({ id: 12 } as never)
      .mockResolvedValueOnce({ id: 7, username: "member@example.test", is_active: 0 } as never);
    mockedExecute.mockResolvedValueOnce({ lastInsertRowid: 7 } as never);
    const rawPassword = "UserChosen!1234";
    const response = await handleAdminUserRoutes(new Request("http://localhost/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "member@example.test",
        full_name: "Member Admin",
        password: rawPassword,
      }),
    }), "admin/users");

    expect(response?.status).toBe(201);
    expect(mockedHashPassword).toHaveBeenCalledOnce();
    expect(mockedHashPassword.mock.calls[0][0]).not.toBe(rawPassword);
    expect(mockedHashPassword.mock.calls[0][0]).toHaveLength(64);
    const [sql, args] = mockedExecute.mock.calls[0];
    expect(sql).toContain("VALUES (?, ?, ?, 0, 0, 'revoked')");
    expect(args).not.toContain(rawPassword);
  });
});
