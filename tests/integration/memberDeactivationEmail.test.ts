import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("automatic member deactivation E-mail", () => {
  test("commits deactivation, queues immediately and records provider acceptance once", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gnsrl-member-deactivation-email-"));
    temporaryDirectories.push(directory);
    vi.stubEnv("GNSRL_LOCAL_DATABASE_URL", `file:${join(directory, "database.db")}`);
    vi.stubEnv("RESEND_API_KEY", "deactivation-provider-test-key");

    const database = await import("../../backend/vercel/database");
    const lifecycle = await import("../../backend/vercel/modules/membership/membershipLifecycleService");
    await database.prepareDatabase();

    const sa = (await database.firstRow("SELECT * FROM admin_users WHERE sa_slot = 'primary'"))!;
    const actor = {
      id: Number(sa.id),
      username: String(sa.username),
      full_name: String(sa.full_name),
      roles: ["Master Admin"],
      permissions: [],
      approval_scopes: [],
      session_id: "deactivation-email-test",
      is_super_admin: true,
      is_master_admin: true,
    };
    const requestInsert = await database.execute(
      "INSERT INTO membership_requests(full_name, email, status) VALUES ('Delivery Member', 'delivery.member@example.test', 'approved')",
    );
    const memberInsert = await database.execute(
      `INSERT INTO members(request_id, membership_id, full_name, email, start_date, end_date, tenure_months)
       VALUES (?, 'GNSRL-DEACT-1', 'Delivery Member', 'delivery.member@example.test', '2026-01-01', '2027-01-01', 12)`,
      [Number(requestInsert.lastInsertRowid)],
    );
    const memberId = Number(memberInsert.lastInsertRowid);
    const member = (await database.firstRow("SELECT * FROM members WHERE id = ?", [memberId]))!;
    await database.execute(
      "UPDATE system_email_settings SET sender_name = 'GNSRL', sender_email = 'mail@example.test' WHERE id = 1",
    );
    await database.execute(
      `UPDATE email_message_templates SET is_active = 1, send_automatically = 1, delay_minutes = 600
       WHERE message_type = 'membership_deactivated'`,
    );

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      void input;
      void init;
      return Response.json({ id: "deactivation-provider-message" }, { status: 202 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const eventKey = `membership-deactivated:${memberId}:integration`;

    await lifecycle.changeMemberActivation({
      request: new Request(`https://example.test/api/admin/members/${memberId}/activation`, { method: "PUT" }),
      actor,
      member: member as Record<string, unknown>,
      memberId,
      isActive: false,
      reason: "Requested by the member",
      eventKey,
    });

    expect(await database.firstRow("SELECT is_active, deactivation_reason FROM members WHERE id = ?", [memberId]))
      .toMatchObject({ is_active: 0, deactivation_reason: "Requested by the member" });
    expect(await database.firstRow("SELECT status FROM outbox_events WHERE event_key = ?", [eventKey]))
      .toMatchObject({ status: "pending" });

    const { processDueEmailDeliveries } = await import("../../backend/vercel/adminEmailRoutes");
    await expect(processDueEmailDeliveries()).resolves.toMatchObject({ materialized: 1, accepted: 1 });
    await expect(processDueEmailDeliveries()).resolves.toMatchObject({ materialized: 0, accepted: 0 });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
      from: "GNSRL <mail@example.test>",
      to: ["delivery.member@example.test"],
      subject: expect.stringContaining("GNSRL-DEACT-1"),
    });
    expect(await database.firstRow(
      "SELECT status, provider_message_id FROM email_delivery_logs WHERE idempotency_key = ?",
      [eventKey],
    )).toMatchObject({ status: "accepted", provider_message_id: "deactivation-provider-message" });
    expect(Number((await database.firstRow(
      "SELECT COUNT(*) AS count FROM admin_audit_logs WHERE action = 'Deactivated member' AND target_id = ?",
      [String(memberId)],
    ))?.count)).toBe(1);
    database.getDatabase().close();
  }, 20_000);
});
