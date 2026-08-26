import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.resetModules();
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("membership lifecycle transaction boundary", () => {
  test("an outbox failure rolls back approval, rejection and deactivation business changes and Audit", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gnsrl-membership-atomic-"));
    temporaryDirectories.push(directory);
    vi.stubEnv("GNSRL_LOCAL_DATABASE_URL", `file:${join(directory, "database.db")}`);
    vi.stubEnv("GNSRL_BOOTSTRAP_ADMIN_EMAIL", "atomic.sa@gnsrl.test");
    vi.stubEnv("GNSRL_BOOTSTRAP_ADMIN_PASSWORD", "Atomic#123456789");
    vi.stubEnv("GNSRL_BOOTSTRAP_ADMIN_NAME", "Atomic Super Admin");

    const database = await import("../../backend/vercel/database");
    const lifecycle = await import("../../backend/vercel/modules/membership/membershipLifecycleService");
    await database.prepareDatabase();
    const sa = (await database.firstRow("SELECT * FROM admin_users WHERE sa_slot = 'primary'"))!;
    const actor = {
      id: Number(sa.id), username: String(sa.username), full_name: String(sa.full_name),
      roles: ["Master Admin"], permissions: [], approval_scopes: [], session_id: "atomic-test",
      is_super_admin: true, is_master_admin: true,
    };
    const auditBefore = Number((await database.firstRow("SELECT COUNT(*) AS count FROM admin_audit_logs"))?.count);

    const approvalInsert = await database.execute(
      "INSERT INTO membership_requests(full_name, email, status) VALUES (?, ?, 'pending')",
      ["Approval Rollback", "approval.rollback@example.test"],
    );
    const approvalId = Number(approvalInsert.lastInsertRowid);
    const application = (await database.firstRow("SELECT * FROM membership_requests WHERE id = ?", [approvalId]))!;
    const nextNumber = Number((await database.firstRow("SELECT next_number FROM membership_id_settings WHERE id = 1"))?.next_number);
    await database.execute(
      "INSERT INTO outbox_events(event_key, event_type, aggregate_type, aggregate_id) VALUES (?, 'email.workflow', 'test', 'test')",
      ["approval-outbox-collision"],
    );
    await expect(lifecycle.approveMembershipApplication({
      request: new Request(`https://example.test/api/admin/membership-requests/${approvalId}/approve`, { method: "POST" }),
      actor, application: application as Record<string, unknown>, requestId: approvalId,
      startDate: new Date("2026-08-26T00:00:00.000Z"), tenureMonths: 12,
      paymentStatus: "pending", paymentReference: "", publicVisibility: "none",
      eventKey: "approval-outbox-collision",
    })).rejects.toBeTruthy();
    expect(await database.firstRow("SELECT id FROM members WHERE request_id = ?", [approvalId])).toBeUndefined();
    expect(await database.firstRow("SELECT status FROM membership_requests WHERE id = ?", [approvalId])).toMatchObject({ status: "pending" });
    expect(Number((await database.firstRow("SELECT next_number FROM membership_id_settings WHERE id = 1"))?.next_number)).toBe(nextNumber);

    const rejectionInsert = await database.execute(
      "INSERT INTO membership_requests(full_name, email, status) VALUES (?, ?, 'pending')",
      ["Rejection Rollback", "rejection.rollback@example.test"],
    );
    const rejectionId = Number(rejectionInsert.lastInsertRowid);
    const rejectedApplication = (await database.firstRow("SELECT * FROM membership_requests WHERE id = ?", [rejectionId]))!;
    await database.execute(
      "INSERT INTO outbox_events(event_key, event_type, aggregate_type, aggregate_id) VALUES (?, 'email.workflow', 'test', 'test')",
      ["rejection-outbox-collision"],
    );
    await expect(lifecycle.rejectMembershipApplication({
      request: new Request(`https://example.test/api/admin/membership-requests/${rejectionId}/reject`, { method: "POST" }),
      actor, application: rejectedApplication as Record<string, unknown>, requestId: rejectionId,
      eventKey: "rejection-outbox-collision",
    })).rejects.toBeTruthy();
    expect(await database.firstRow("SELECT status FROM membership_requests WHERE id = ?", [rejectionId])).toMatchObject({ status: "pending" });

    const member = (await database.firstRow(
      `SELECT members.* FROM members LEFT JOIN admin_users
       ON admin_users.username = members.email OR admin_users.secondary_email = members.email
       WHERE members.is_active = 1 AND COALESCE(admin_users.is_super_admin, 0) = 0 LIMIT 1`,
    ))!;
    await database.execute(
      "INSERT INTO outbox_events(event_key, event_type, aggregate_type, aggregate_id) VALUES (?, 'email.workflow', 'test', 'test')",
      ["deactivation-outbox-collision"],
    );
    await expect(lifecycle.changeMemberActivation({
      request: new Request(`https://example.test/api/admin/members/${member.id}/activation`, { method: "PUT" }),
      actor, member: member as Record<string, unknown>, memberId: Number(member.id),
      isActive: false, reason: "Atomic rollback test", eventKey: "deactivation-outbox-collision",
    })).rejects.toBeTruthy();
    expect(await database.firstRow("SELECT is_active FROM members WHERE id = ?", [Number(member.id)])).toMatchObject({ is_active: 1 });
    expect(Number((await database.firstRow("SELECT COUNT(*) AS count FROM admin_audit_logs"))?.count)).toBe(auditBefore);
    database.getDatabase().close();
  }, 20_000);
});
