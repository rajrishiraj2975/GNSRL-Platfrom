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

describe("targeted Admin test E-mail delivery", () => {
  test("resolves one active Member and reuses the provider idempotency key without flushing other mail", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gnsrl-email-test-"));
    temporaryDirectories.push(directory);
    vi.stubEnv("GNSRL_LOCAL_DATABASE_URL", `file:${join(directory, "database.db")}`);
    vi.stubEnv("RESEND_API_KEY", "provider-test-key");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      void input;
      void init;
      return new Response(null, { status: 202 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const database = await import("../../backend/vercel/database");
    const service = await import("../../backend/vercel/emailTestService");
    await database.prepareDatabase();
    await database.execute(
      "UPDATE system_email_settings SET sender_name = 'GNSRL', sender_email = 'mail@example.test', reply_to_email = 'support@example.test' WHERE id = 1",
    );
    const request = await database.execute(
      "INSERT INTO membership_requests(full_name, email, status) VALUES ('Test Member', 'member@example.test', 'approved')",
    );
    const member = await database.execute(
      `INSERT INTO members(request_id, membership_id, full_name, email, start_date, end_date, tenure_months)
       VALUES (?, 'GNSRL-TEST-1', 'Test Member', 'member@example.test', '2026-01-01', '2030-01-01', 48)`,
      [Number(request.lastInsertRowid)],
    );
    const recipient = await service.resolveEmailTestRecipient(Number(member.lastInsertRowid));
    expect(service.renderTestTemplate(
      "Dear {full_name}: {membership_id} ends {membership_end_date}. Effective: {access_effective_at}. Reset: {password_reset_url}. Expires: {link_expiry}.",
      recipient,
    )).toMatch(/^Dear Test Member: GNSRL-TEST-1 ends 2030-01-01\. Effective: \d{4}-\d{2}-\d{2}\. Reset: https:\/\/example\.invalid\/gnsrl-test\. Expires: 60 minutes\.$/);
    await database.execute(
      `INSERT INTO email_delivery_logs(
        recipient, sender_email, subject, content, status, scheduled_for, idempotency_key
      ) VALUES ('unrelated@example.test', 'mail@example.test', 'Unrelated production mail', 'Do not flush', 'queued', CURRENT_TIMESTAMP, 'unrelated-production-mail')`,
    );
    const primary = (await database.firstRow("SELECT * FROM admin_users WHERE sa_slot = 'primary'"))!;
    const actor = {
      id: Number(primary.id), username: String(primary.username), full_name: String(primary.full_name),
      roles: [], permissions: [], approval_scopes: [], session_id: "test", is_super_admin: true, is_master_admin: true,
    };
    const input = {
      request: new Request("https://example.test/api/admin/email-settings/test", { method: "POST" }),
      user: actor,
      recipient,
      requestId: "same-test-request-1",
      context: { kind: "system_sender" as const, key: "system", label: "System Sender" },
      sender: "GNSRL <mail@example.test>",
      subject: "Test mail: GNSRL System Sender",
      content: "Dear Test Member, your membership ends 2030-01-01.",
      replyTo: "support@example.test",
    };

    await expect(service.sendTestEmail(input)).resolves.toMatchObject({
      status: "accepted",
      recipient: "member@example.test",
      recipient_member: { id: Number(member.lastInsertRowid), membership_id: "GNSRL-TEST-1" },
    });
    await expect(service.sendTestEmail(input)).resolves.toMatchObject({ status: "accepted" });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
      to: ["member@example.test"],
      subject: "Test mail: GNSRL System Sender",
    });
    expect(Number((await database.firstRow("SELECT COUNT(*) AS count FROM outbox_events WHERE event_type = 'email.test'"))?.count)).toBe(1);
    expect(Number((await database.firstRow("SELECT COUNT(*) AS count FROM email_delivery_logs WHERE subject LIKE 'Test mail:%'"))?.count)).toBe(1);
    expect(await database.firstRow(
      "SELECT status, accepted_at FROM email_delivery_logs WHERE subject LIKE 'Test mail:%'",
    )).toMatchObject({ status: "accepted", accepted_at: expect.any(String) });
    expect(Number((await database.firstRow("SELECT COUNT(*) AS count FROM admin_audit_logs WHERE action = 'Requested test E-mail'"))?.count)).toBe(1);
    expect(await database.firstRow("SELECT status FROM email_delivery_logs WHERE idempotency_key = 'unrelated-production-mail'"))
      .toMatchObject({ status: "queued" });
    database.getDatabase().close();
  }, 30_000);

  test("records a clear not-configured result without calling a provider", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gnsrl-email-not-configured-"));
    temporaryDirectories.push(directory);
    vi.stubEnv("GNSRL_LOCAL_DATABASE_URL", `file:${join(directory, "database.db")}`);
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      void input;
      void init;
      return Promise.resolve(new Response(null, { status: 500 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const database = await import("../../backend/vercel/database");
    const service = await import("../../backend/vercel/emailTestService");
    await database.prepareDatabase();
    const request = await database.execute(
      "INSERT INTO membership_requests(full_name, email, status) VALUES ('No Provider', 'no-provider@example.test', 'approved')",
    );
    const member = await database.execute(
      `INSERT INTO members(request_id, membership_id, full_name, email, start_date, end_date, tenure_months)
       VALUES (?, 'GNSRL-TEST-2', 'No Provider', 'no-provider@example.test', '2026-01-01', '2030-01-01', 48)`,
      [Number(request.lastInsertRowid)],
    );
    const recipient = await service.resolveEmailTestRecipient(Number(member.lastInsertRowid));
    const primary = (await database.firstRow("SELECT * FROM admin_users WHERE sa_slot = 'primary'"))!;
    const response = await service.sendTestEmail({
      request: new Request("https://example.test/api/admin/email-settings/test", { method: "POST" }),
      user: {
        id: Number(primary.id), username: String(primary.username), full_name: String(primary.full_name),
        roles: [], permissions: [], approval_scopes: [], session_id: "test", is_super_admin: true, is_master_admin: true,
      },
      recipient,
      requestId: "not-configured-request-1",
      context: { kind: "system_sender", key: "system", label: "System Sender" },
      sender: "",
      subject: "Test mail: GNSRL System Sender",
      content: "Dear No Provider, your membership ends 2030-01-01.",
    });

    expect(response).toMatchObject({ status: "not_configured", recipient: "no-provider@example.test" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await database.firstRow("SELECT status, error_message FROM email_delivery_logs"))
      .toMatchObject({ status: "failed", error_message: expect.stringContaining("not configured") });
    database.getDatabase().close();
  }, 30_000);
});
