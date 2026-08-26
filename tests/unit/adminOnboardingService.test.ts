import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../../backend/vercel/database", () => ({
  firstRow: vi.fn(),
  numberValue: (value: unknown) => Number(value ?? 0),
  rows: vi.fn(),
  stringValue: (value: unknown) => String(value ?? ""),
}));
vi.mock("../../backend/vercel/transactionalEvents", () => ({
  executeAuditedMutation: vi.fn(),
}));

import { firstRow, rows } from "../../backend/vercel/database";
import { executeAuditedMutation } from "../../backend/vercel/transactionalEvents";
import { assignAdminRolesWithOnboarding } from "../../backend/vercel/modules/adminAccess/adminOnboardingService";

const mockedFirstRow = vi.mocked(firstRow);
const mockedRows = vi.mocked(rows);
const mockedMutation = vi.mocked(executeAuditedMutation);
const now = new Date("2026-08-26T08:00:00.000Z");
const actor = {
  id: 1,
  username: "sa@example.test",
  full_name: "Primary SA",
  roles: ["Master Admin"],
  permissions: [],
  approval_scopes: [],
  session_id: "session-1",
  is_super_admin: true,
  is_master_admin: true,
};
const target = {
  id: 7,
  username: "member@example.test",
  secondary_email: "",
  full_name: "Member Admin",
  is_active: 1,
  is_super_admin: 0,
  force_password_change: 0,
  invitation_status: "active",
  membership_id: "GNSRL-0007",
  member_is_active: 1,
  member_is_deleted: 0,
  membership_end_date: "2027-08-26",
};
const role = {
  id: 3,
  name: "Membership Approver",
  permissions_json: JSON.stringify(["membership.member.edit"]),
  approval_scopes_json: JSON.stringify(["membership"]),
};
const request = new Request("http://localhost/api/admin/users/7/roles", { method: "PUT" });
const sqlOf = (statement: unknown) => typeof statement === "string"
  ? statement
  : String((statement as { sql?: unknown }).sql ?? "");
const argsOf = (statement: unknown) => (statement as { args?: unknown[] }).args ?? [];

describe("Admin onboarding role service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedMutation.mockResolvedValue([] as never);
  });

  test("first role grant stores only a token hash and atomically queues the invitation", async () => {
    mockedFirstRow.mockResolvedValueOnce(target as never).mockResolvedValueOnce({
      reply_to_email: "support@example.test",
      sender_email: "sender@example.test",
    } as never);
    mockedRows.mockResolvedValueOnce([role] as never).mockResolvedValueOnce([] as never);

    const result = await assignAdminRolesWithOnboarding({
      request,
      actor,
      targetUserId: 7,
      roleIds: [3],
      tokenFactory: () => "raw-one-use-token-1234567890",
      publicSiteUrl: "http://127.0.0.1:3001",
      now,
    });

    expect(result.action).toBe("invitation_required");
    expect(result.setupUrl).toContain("raw-one-use-token-1234567890");
    const mutation = mockedMutation.mock.calls[0][0];
    const invitationInsert = mutation.statements.find((statement) => sqlOf(statement).includes("INSERT INTO admin_invitations"));
    expect(argsOf(invitationInsert)[1]).toMatch(/^[a-f0-9]{64}$/);
    expect(argsOf(invitationInsert)).not.toContain("raw-one-use-token-1234567890");
    expect(mutation.statements.some((statement) => sqlOf(statement).includes("force_password_change = 1"))).toBe(true);
    expect(mutation.statements.some((statement) => sqlOf(statement).includes("UPDATE admin_sessions"))).toBe(true);
    expect(mutation.outbox?.[0]).toMatchObject({
      eventType: "email.workflow",
      payload: { messageType: "admin_access_invitation", recipient: "member@example.test" },
    });
  });

  test("an established role change queues the access confirmation without a password invitation", async () => {
    mockedFirstRow.mockResolvedValueOnce(target as never).mockResolvedValueOnce({ sender_email: "sender@example.test" } as never);
    mockedRows
      .mockResolvedValueOnce([{ ...role, id: 4, name: "Content Publisher" }] as never)
      .mockResolvedValueOnce([role] as never);

    const result = await assignAdminRolesWithOnboarding({
      request,
      actor,
      targetUserId: 7,
      roleIds: [4],
      now,
    });

    expect(result.action).toBe("access_changed");
    const mutation = mockedMutation.mock.calls[0][0];
    expect(mutation.statements.some((statement) => sqlOf(statement).includes("admin_invitations"))).toBe(false);
    expect(mutation.outbox?.[0].payload).toMatchObject({ messageType: "admin_role_access_confirmation" });
  });

  test("removing every role deactivates access, ends sessions and sends confirmation", async () => {
    mockedFirstRow.mockResolvedValueOnce(target as never).mockResolvedValueOnce({ sender_email: "sender@example.test" } as never);
    mockedRows.mockResolvedValueOnce([role] as never);

    const result = await assignAdminRolesWithOnboarding({
      request,
      actor,
      targetUserId: 7,
      roleIds: [],
      now,
    });

    expect(result.action).toBe("access_revoked");
    const mutation = mockedMutation.mock.calls[0][0];
    expect(mutation.statements.some((statement) => sqlOf(statement).includes("is_active = 0"))).toBe(true);
    expect(mutation.statements.some((statement) => sqlOf(statement).includes("UPDATE admin_sessions"))).toBe(true);
    expect(mutation.outbox?.[0].payload).toMatchObject({ messageType: "admin_role_access_confirmation" });
  });
});
