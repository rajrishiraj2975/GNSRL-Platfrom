import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  execute: vi.fn(),
  executeBatch: vi.fn(),
  firstRow: vi.fn(),
  rows: vi.fn(),
  userView: vi.fn(),
}));

vi.mock("../../backend/vercel/database", () => ({
  execute: mocks.execute,
  executeBatch: mocks.executeBatch,
  firstRow: mocks.firstRow,
  rows: mocks.rows,
  booleanFromDb: (value: unknown) => Boolean(Number(value ?? 0)),
  numberValue: (value: unknown) => Number(value ?? 0),
  stringValue: (value: unknown) => String(value ?? ""),
}));

vi.mock("../../backend/vercel/security", () => ({
  authorize: mocks.authorize,
  authorizePermission: mocks.authorize,
  hashPassword: vi.fn(),
  passwordPolicyError: vi.fn().mockReturnValue(""),
  verifyPassword: vi.fn().mockReturnValue(true),
}));

vi.mock("../../backend/vercel/serializers", () => ({ userView: mocks.userView }));
vi.mock("../../backend/vercel/transactionalEvents", () => ({ outboxInsertStatement: vi.fn() }));

import { handleAdminWorkspaceRoutes } from "../../backend/vercel/adminWorkspaceRoutes";
import { handleAdminMembershipRoutes } from "../../backend/vercel/adminMembershipRoutes";

const identity = (isSuperAdmin: boolean) => ({
  id: 7,
  username: "member@example.org",
  full_name: "Member Admin",
  roles: [],
  permissions: [],
  approval_scopes: [],
  session_id: "session-7",
  is_super_admin: isSuperAdmin,
  is_master_admin: isSuperAdmin,
});

const request = (method: string, path: string, body: Record<string, unknown>) => new Request(`http://localhost/api/${path}`, {
  method,
  headers: { authorization: "Bearer test", "content-type": "application/json" },
  body: JSON.stringify(body),
});

describe("Admin profile login E-mail policy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authorize.mockResolvedValue(identity(false));
    mocks.rows.mockResolvedValue([]);
  });

  test("ordinary Admins cannot change Secondary login E-mail through profile details", async () => {
    await expect(handleAdminWorkspaceRoutes(request("PUT", "admin/profile", {
      full_name: "Member Admin",
      mobile: "",
      secondary_email: "new@example.org",
    }), "admin/profile")).rejects.toMatchObject({
      status: 403,
      message: "Registration E-mail changes are completed by a Super Admin from the Members editor",
    });
    expect(mocks.execute).not.toHaveBeenCalled();
  });

  test("ordinary Admins cannot create a Primary E-mail change request", async () => {
    await expect(handleAdminWorkspaceRoutes(request("POST", "admin/profile/change-request", {
      change_type: "email",
      value: "new@example.org",
    }), "admin/profile/change-request")).rejects.toMatchObject({ status: 403 });
    expect(mocks.execute).not.toHaveBeenCalled();
  });

  test("the Primary SA exception is routed to Protected Access, not the generic profile API", async () => {
    mocks.authorize.mockResolvedValue(identity(true));
    await expect(handleAdminWorkspaceRoutes(request("POST", "admin/profile/change-request", {
      change_type: "secondary_email",
      value: "new@example.org",
    }), "admin/profile/change-request")).rejects.toMatchObject({
      status: 403,
      message: "Use Protected Access > Super Admins to change a Super Admin login E-mail",
    });
  });

  test("the Members editor cannot bypass the protected Primary SA identity route", async () => {
    mocks.authorize.mockResolvedValue(identity(true));
    mocks.firstRow
      .mockResolvedValueOnce({ id: 4, request_id: 8, email: "primary@example.org" })
      .mockResolvedValueOnce(undefined);
    mocks.rows.mockResolvedValueOnce([{ id: 7, sa_slot: "primary" }]);

    await expect(handleAdminMembershipRoutes(request("PUT", "admin/members/4/email", {
      email: "new-primary@example.org",
    }), "admin/members/4/email")).rejects.toMatchObject({
      status: 409,
      message: "Use Protected Access > Super Admins to change the Primary Super Admin login E-mail",
    });
    expect(mocks.executeBatch).not.toHaveBeenCalled();
  });
});
