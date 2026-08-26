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
  assertSecurityReady: vi.fn(),
  authorize: vi.fn(),
  createToken: vi.fn(),
  verifyPassword: vi.fn(() => true),
}));
vi.mock("../../backend/vercel/auditLog", () => ({ recordAudit: vi.fn() }));

import { firstRow } from "../../backend/vercel/database";
import { handleAuthRoutes } from "../../backend/vercel/authRoutes";

const mockedFirstRow = vi.mocked(firstRow);

describe("Admin login eligibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedFirstRow.mockResolvedValue(undefined as never);
  });

  test("queries only activated invitations with no forced password change and a live role", async () => {
    const request = new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "member@example.test", password: "Secure!1234" }),
    });
    await expect(handleAuthRoutes(request, "auth/login")).rejects.toMatchObject({ status: 401 });
    const sql = String(mockedFirstRow.mock.calls[0][0]);
    expect(sql).toContain("invitation_status = 'active'");
    expect(sql).toContain("force_password_change = 0");
    expect(sql).toContain("is_super_admin = 1 AND sa_slot = 'primary'");
    expect(sql).toContain("LOWER(secondary_email)");
    expect(sql).toContain("EXISTS");
    expect(sql).toContain("user_roles");
    expect(sql).toContain("members.is_active = 1");
    expect(sql).toContain("members.is_deleted = 0");
    expect(sql).toContain("date(members.end_date) >= date('now')");
  });
});
