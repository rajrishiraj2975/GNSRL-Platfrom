import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../../backend/vercel/database", () => ({
  execute: vi.fn(),
}));

vi.mock("../../backend/vercel/security", () => ({
  authorize: vi.fn(),
}));

import {
  recordAdminMutation,
  requiresCentralMutationAudit,
  transactionallyAuditedPath,
} from "../../backend/vercel/auditLog";
import { execute } from "../../backend/vercel/database";
import { authorize } from "../../backend/vercel/security";

const actor = {
  id: 7,
  username: "admin@example.test",
  full_name: "Admin User",
  roles: ["Admin"],
  permissions: [],
  approval_scopes: [],
  session_id: "session-7",
  is_super_admin: false,
  is_master_admin: true,
};

describe("central Admin mutation Audit policy", () => {
  beforeEach(() => vi.clearAllMocks());

  test("recognizes atomically audited routes, including membership workflows", () => {
    expect(transactionallyAuditedPath("admin/renewals/2/complete")).toBe(true);
    expect(transactionallyAuditedPath("admin/membership-requests/12/approve")).toBe(true);
    expect(transactionallyAuditedPath("admin/membership-requests/12/reject")).toBe(true);
    expect(transactionallyAuditedPath("admin/members/9/activation")).toBe(true);
    expect(transactionallyAuditedPath("admin/members/9/restore")).toBe(true);
    expect(requiresCentralMutationAudit("PUT", "admin/members/9")).toBe(true);
    expect(requiresCentralMutationAudit("GET", "admin/members/9")).toBe(false);
  });

  test("propagates an Audit write failure so the enclosing request transaction rolls back", async () => {
    vi.mocked(execute).mockRejectedValueOnce(new Error("forced Audit failure"));
    await expect(recordAdminMutation(
      new Request("http://localhost/api/admin/members/9", { method: "PUT" }),
      "admin/members/9",
      200,
      actor,
    )).rejects.toThrow("forced Audit failure");
    expect(authorize).not.toHaveBeenCalled();
  });
});
