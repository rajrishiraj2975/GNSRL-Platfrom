import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ authorizePermission: vi.fn() }));

vi.mock("../../backend/vercel/security", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../backend/vercel/security")>(),
  authorizePermission: mocks.authorizePermission,
}));

import { handleAdminMembershipRoutes } from "../../backend/vercel/adminMembershipRoutes";
import * as database from "../../backend/vercel/database";

const temporaryDirectories: string[] = [];
const memberRequest = (method: string, memberId: number, action = "") => new Request(
  `https://example.test/api/admin/members/${memberId}${action ? `/${action}` : ""}`,
  { method, headers: { "X-GNSRL-Timezone": "Asia/Kolkata" } },
);

afterEach(async () => {
  database.getDatabase().close();
  vi.unstubAllEnvs();
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("deleted member recovery", () => {
  test("recovers the same Membership ID and retained form answers without restoring access", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gnsrl-member-recovery-"));
    temporaryDirectories.push(directory);
    vi.stubEnv("GNSRL_LOCAL_DATABASE_URL", `file:${join(directory, "database.db")}`);
    await database.prepareDatabase();

    const primary = (await database.firstRow(
      "SELECT id, username, full_name FROM admin_users WHERE sa_slot = 'primary'",
    ))!;
    const actor = {
      id: Number(primary.id), username: String(primary.username), full_name: String(primary.full_name),
      roles: ["Master Admin"], permissions: ["membership.member.change_status"], approval_scopes: [],
      session_id: "recovery-session", is_super_admin: true, is_master_admin: true,
    };
    mocks.authorizePermission.mockResolvedValue(actor);

    const member = (await database.firstRow(
      `SELECT members.*, admin_users.id AS admin_user_id FROM members
       JOIN admin_users ON admin_users.username = members.email
       WHERE members.email LIKE 'demo.team%@gnsrl.local' AND members.is_deleted = 0
       ORDER BY members.id LIMIT 1`,
    ))!;
    const memberId = Number(member.id);
    const requestId = Number(member.request_id);
    const adminUserId = Number(member.admin_user_id);
    const membershipId = String(member.membership_id);
    await database.execute(
      `INSERT OR REPLACE INTO membership_request_answers(request_id, field_key, label, value)
       VALUES (?, 'recovery_evidence', 'Recovery evidence', 'Original membership form answer')`,
      [requestId],
    );
    const role = (await database.firstRow("SELECT id FROM roles WHERE name = 'Membership Approver'"))!;
    await database.execute("INSERT OR IGNORE INTO user_roles(user_id, role_id) VALUES (?, ?)", [adminUserId, Number(role.id)]);
    await database.execute("UPDATE admin_users SET is_active = 1 WHERE id = ?", [adminUserId]);

    const deleted = await handleAdminMembershipRoutes(
      memberRequest("DELETE", memberId), `admin/members/${memberId}`,
    );
    expect(await deleted?.json()).toMatchObject({ status: "deleted", id: memberId, membership_id: membershipId });
    expect(await database.firstRow("SELECT is_deleted, membership_id, request_id FROM members WHERE id = ?", [memberId]))
      .toMatchObject({ is_deleted: 1, membership_id: membershipId, request_id: requestId });
    expect(await database.firstRow(
      "SELECT value FROM membership_request_answers WHERE request_id = ? AND field_key = 'recovery_evidence'", [requestId],
    )).toMatchObject({ value: "Original membership form answer" });

    const restoredResponse = await handleAdminMembershipRoutes(
      memberRequest("POST", memberId, "restore"), `admin/members/${memberId}/restore`,
    );
    expect(await restoredResponse?.json()).toMatchObject({
      id: memberId,
      membership_id: membershipId,
      is_deleted: false,
      is_active: false,
      membership_status: "deactivated",
      public_visibility: "none",
      admin_login_active: false,
      admin_roles: [],
    });
    expect(await database.firstRow("SELECT id, membership_id, request_id, is_deleted FROM members WHERE id = ?", [memberId]))
      .toMatchObject({ id: memberId, membership_id: membershipId, request_id: requestId, is_deleted: 0 });
    expect(await database.firstRow(
      "SELECT value FROM membership_request_answers WHERE request_id = ? AND field_key = 'recovery_evidence'", [requestId],
    )).toMatchObject({ value: "Original membership form answer" });
    expect(await database.firstRow("SELECT is_deleted FROM membership_requests WHERE id = ?", [requestId]))
      .toMatchObject({ is_deleted: 0 });
    expect(await database.firstRow("SELECT is_active FROM admin_users WHERE id = ?", [adminUserId]))
      .toMatchObject({ is_active: 0 });
    expect(Number((await database.firstRow("SELECT COUNT(*) AS count FROM user_roles WHERE user_id = ?", [adminUserId]))?.count))
      .toBe(0);
    expect(await database.firstRow(
      "SELECT action, summary FROM admin_audit_logs WHERE request_path = ? ORDER BY id DESC LIMIT 1",
      [`admin/members/${memberId}/restore`],
    )).toMatchObject({
      action: "Recovered member",
      summary: expect.stringContaining(`same Membership ID ${membershipId}`),
    });

    await expect(handleAdminMembershipRoutes(
      memberRequest("POST", memberId, "restore"), `admin/members/${memberId}/restore`,
    )).rejects.toMatchObject({ status: 409, message: "Only a deleted member can be recovered" });
  }, 30_000);
});
