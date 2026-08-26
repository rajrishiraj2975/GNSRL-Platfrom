import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../../backend/vercel/database", () => ({
  booleanFromDb: (value: unknown) => Boolean(Number(value ?? 0)),
  execute: vi.fn(),
  firstRow: vi.fn(),
  numberValue: (value: unknown) => Number(value ?? 0),
  rows: vi.fn(),
  stringValue: (value: unknown) => String(value ?? ""),
}));

import {
  authorize,
  createToken,
  hashPassword,
  passwordPolicyError,
  requireAnyPermission,
  requirePermission,
  verifyPassword,
} from "../../backend/vercel/security";
import { execute, firstRow, rows } from "../../backend/vercel/database";

const mockedExecute = vi.mocked(execute);
const mockedFirstRow = vi.mocked(firstRow);
const mockedRows = vi.mocked(rows);

const permissionUser = (overrides: Partial<Awaited<ReturnType<typeof authorize>>> = {}) => ({
  id: 9,
  username: "admin@example.test",
  full_name: "Role Admin",
  roles: [],
  permissions: [],
  approval_scopes: [],
  session_id: "session-9",
  is_super_admin: false,
  is_master_admin: false,
  ...overrides,
});

describe("stable administrator permission policy", () => {
  test("allows an ordinary administrator only when the exact code is assigned", () => {
    const user = permissionUser({ permissions: ["membership.form.manage"] });
    expect(requirePermission(user, "membership.form.manage")).toBe(user);
    expect(() => requirePermission(user, "membership.id.configure"))
      .toThrow("membership.id.configure");
  });

  test("does not treat a legacy role name as an authorization bypass", () => {
    const legacyAdmin = permissionUser({ roles: ["Admin"], is_master_admin: true });
    expect(() => requirePermission(legacyAdmin, "membership.member.edit"))
      .toThrow("membership.member.edit");
  });

  test("preserves the explicit Super Admin bypass", () => {
    const superAdmin = permissionUser({ is_super_admin: true, is_master_admin: true });
    expect(requirePermission(superAdmin, "notifications.sender.configure")).toBe(superAdmin);
    expect(requireAnyPermission(superAdmin, ["content.library.create_edit", "membership.member.edit"]))
      .toBe(superAdmin);
  });

  test("accepts any one permission but fails closed for an empty policy", () => {
    const user = permissionUser({ permissions: ["content.library.create_edit"] });
    expect(requireAnyPermission(user, ["content.program.create_edit", "content.library.create_edit"]))
      .toBe(user);
    expect(() => requireAnyPermission(user, [])).toThrow("At least one permission is required");
  });
});

describe("administrator password security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  test("accepts the documented minimum password policy", () => {
    expect(passwordPolicyError("A!1234bc")).toBe("");
  });

  test.each([
    ["A!1234b", "fewer than eight characters"],
    ["a!1234bc", "no uppercase character"],
    ["Ab1234cd", "no special character"],
    ["A!123bcd", "fewer than four digits"],
    ["A 1234bc", "a space instead of a special character"],
  ])("rejects a password with %s (%s)", (password) => {
    expect(passwordPolicyError(password)).toBe(
      "Use at least 8 characters, including 1 uppercase letter, 1 special character, and 4 digits.",
    );
  });

  test("hashes passwords and verifies only the matching plain text", () => {
    const encoded = hashPassword("A!1234bc");

    expect(encoded).toMatch(/^pbkdf2_sha256\$600000\$/);
    expect(verifyPassword("A!1234bc", encoded)).toBe(true);
    expect(verifyPassword("A!1234bd", encoded)).toBe(false);
    expect(verifyPassword("A!1234bc", "not-a-supported-hash")).toBe(false);
  }, 15_000);
});

describe("administrator membership eligibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("ends every session when a non-SA linked membership is no longer eligible", async () => {
    mockedFirstRow
      .mockResolvedValueOnce({
        id: 7,
        username: "member@example.test",
        full_name: "Member Admin",
        is_active: 1,
        is_super_admin: 0,
        invitation_status: "active",
        force_password_change: 0,
      } as never)
      .mockResolvedValueOnce(undefined as never);
    const token = createToken(7, "session-7");

    await expect(authorize(new Request("http://localhost/api/admin/me", {
      headers: { Authorization: `Bearer ${token}` },
    }))).rejects.toMatchObject({ status: 401, message: expect.stringContaining("linked membership") });
    expect(mockedExecute).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE admin_sessions SET ended_at"),
      [7],
    );
  });

  test("keeps the protected Super Admin exception independent of membership", async () => {
    const timestamp = new Date().toISOString().slice(0, 19).replace("T", " ");
    mockedFirstRow
      .mockResolvedValueOnce({
        id: 1,
        username: "sa@example.test",
        full_name: "Primary SA",
        is_active: 1,
        is_super_admin: 1,
        invitation_status: "active",
        force_password_change: 0,
      } as never)
      .mockResolvedValueOnce({
        id: "session-1",
        user_id: 1,
        created_at: timestamp,
        last_seen_at: timestamp,
        ended_at: null,
      } as never);
    mockedRows.mockResolvedValueOnce([] as never);
    const token = createToken(1, "session-1");

    await expect(authorize(new Request("http://localhost/api/admin/me", {
      headers: { Authorization: `Bearer ${token}` },
    }))).resolves.toMatchObject({ id: 1, is_super_admin: true });
    expect(mockedFirstRow).toHaveBeenCalledTimes(2);
  });

  test("allows only the protected Primary SA to reach password-change surfaces while forced", async () => {
    const timestamp = new Date().toISOString().slice(0, 19).replace("T", " ");
    const session = { id: "session-1", user_id: 1, created_at: timestamp, last_seen_at: timestamp, ended_at: null };
    const request = new Request("http://localhost/api/admin/me", {
      headers: { Authorization: `Bearer ${createToken(1, "session-1")}` },
    });

    mockedFirstRow
      .mockResolvedValueOnce({ id: 1, username: "primary@example.test", full_name: "Primary SA", is_active: 1, is_super_admin: 1, sa_slot: "primary", invitation_status: "active", force_password_change: 1 } as never)
      .mockResolvedValueOnce(session as never);
    mockedRows.mockResolvedValueOnce([] as never);
    await expect(authorize(request, undefined, { allowForcedPasswordChange: true })).resolves.toMatchObject({ id: 1 });

    mockedFirstRow.mockReset();
    mockedFirstRow.mockResolvedValueOnce({ id: 1, username: "second@example.test", full_name: "Second SA", is_active: 1, is_super_admin: 1, sa_slot: "secondary", invitation_status: "active", force_password_change: 1 } as never);
    await expect(authorize(request, undefined, { allowForcedPasswordChange: true })).rejects.toMatchObject({ status: 401 });
  });
});
