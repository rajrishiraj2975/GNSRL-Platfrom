import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  firstRow: vi.fn(),
}));

vi.mock("../../backend/vercel/database", () => ({
  execute: vi.fn(),
  executeBatch: vi.fn(),
  firstRow: mocks.firstRow,
  numberValue: (value: unknown) => Number(value ?? 0),
  rows: vi.fn(),
  stringValue: (value: unknown) => String(value ?? ""),
}));

vi.mock("../../backend/vercel/security", () => ({
  authorize: mocks.authorize,
  authorizePermission: vi.fn(),
  hashPassword: vi.fn(),
  passwordPolicyError: vi.fn(),
  verifyPassword: vi.fn(),
}));

import { handleAdminWorkspaceRoutes } from "../../backend/vercel/adminWorkspaceRoutes";

const request = new Request("https://admin.gnsrl.test/api/admin/notifications", {
  headers: { Authorization: "Bearer token" },
});

describe("Admin notification permission filtering", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.firstRow.mockImplementation(async (sql: string) => (
      sql.includes("FROM content_entries") ? { count: 3 } : { count: 9 }
    ) as never);
  });

  test("queries and returns only modules the administrator may view", async () => {
    mocks.authorize.mockResolvedValueOnce({
      is_super_admin: false,
      permissions: ["content.library.view"],
    } as never);

    const response = await handleAdminWorkspaceRoutes(request, "admin/notifications");
    expect(await response?.json()).toEqual({
      total: 3,
      items: [{
        id: "content",
        label: "Upcoming content",
        detail: "Scheduled programs, publications and insights",
        count: 3,
        section: "programs",
      }],
    });

    const calls = mocks.firstRow.mock.calls.map(([sql]) => String(sql));
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("FROM content_entries");
    expect(mocks.firstRow.mock.calls[0][1]).toEqual(["publication"]);
  });

  test("links renewal badges to the real Renewals route", async () => {
    mocks.authorize.mockResolvedValueOnce({
      is_super_admin: false,
      permissions: ["membership.renewal.view"],
    } as never);
    mocks.firstRow.mockResolvedValueOnce({ count: 2 } as never);

    const response = await handleAdminWorkspaceRoutes(request, "admin/notifications");
    expect(await response?.json()).toMatchObject({
      total: 2,
      items: [{ id: "expiring", count: 2, section: "renewals" }],
    });
  });
});
