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

const oneWinnerOneConflict = (results: PromiseSettledResult<unknown>[]) => {
  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  const rejected = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
  expect(rejected).toHaveLength(1);
  expect(rejected[0].reason).toMatchObject({ status: 409 });
};

describe("renewal transition concurrency", () => {
  test("concurrent payment, completion and cancellation requests commit only one transition", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gnsrl-renewal-race-"));
    temporaryDirectories.push(directory);
    vi.stubEnv("GNSRL_LOCAL_DATABASE_URL", `file:${join(directory, "database.db")}`);
    vi.stubEnv("GNSRL_BOOTSTRAP_ADMIN_EMAIL", "renewal.sa@gnsrl.test");
    vi.stubEnv("GNSRL_BOOTSTRAP_ADMIN_PASSWORD", "Renewal#123456789");
    vi.stubEnv("GNSRL_BOOTSTRAP_ADMIN_NAME", "Renewal Super Admin");
    vi.stubEnv("TOKEN_SECRET", "renewal-concurrency-test-secret-123456789");

    const database = await import("../../backend/vercel/database");
    const { handleAdminRenewalRoutes } = await import("../../backend/vercel/adminRenewalRoutes");
    const { createToken } = await import("../../backend/vercel/security");
    await database.prepareDatabase();
    const sa = (await database.firstRow("SELECT * FROM admin_users WHERE sa_slot = 'primary'"))!;
    await database.execute("UPDATE admin_users SET force_password_change = 0 WHERE id = ?", [Number(sa.id)]);
    const sessionId = "renewal-concurrency-session";
    await database.execute("INSERT INTO admin_sessions(id, user_id) VALUES (?, ?)", [sessionId, Number(sa.id)]);
    const authorization = `Bearer ${createToken(Number(sa.id), sessionId)}`;

    const requestInsert = await database.execute(
      "INSERT INTO membership_requests(full_name, email, status) VALUES ('Renewal Race', 'renewal.race@example.test', 'approved')",
    );
    const memberInsert = await database.execute(
      `INSERT INTO members(request_id, membership_id, full_name, email, start_date, end_date, tenure_months)
       VALUES (?, 'GNSRL-RACE-1', 'Renewal Race', 'renewal.race@example.test', '2025-10-01', '2026-09-30', 12)`,
      [Number(requestInsert.lastInsertRowid)],
    );
    const memberId = Number(memberInsert.lastInsertRowid);
    const renewalInsert = await database.execute(
      `INSERT INTO membership_renewals(
        member_id, status, previous_start_date, previous_end_date, renewal_start_date,
        renewal_end_date, tenure_months, payment_status, started_by
      ) VALUES (?, 'awaiting_payment', '2025-10-01', '2026-09-30', '2026-10-01', '', 12, 'pending', ?)`,
      [memberId, Number(sa.id)],
    );
    const renewalId = Number(renewalInsert.lastInsertRowid);
    const paymentRequest = (reference: string) => new Request(`https://example.test/api/admin/renewals/${renewalId}/payments`, {
      method: "POST",
      headers: { Authorization: authorization, "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "paid", amount_minor: 10_000, currency: "INR", payment_method: "Bank transfer",
        payment_reference: reference, receipt_number: `RECEIPT-${reference}`, paid_at: "2026-08-26",
      }),
    });

    const paymentResults = await Promise.allSettled([
      handleAdminRenewalRoutes(paymentRequest("TXN-RACE-A"), `admin/renewals/${renewalId}/payments`),
      handleAdminRenewalRoutes(paymentRequest("TXN-RACE-B"), `admin/renewals/${renewalId}/payments`),
    ]);
    oneWinnerOneConflict(paymentResults);
    expect(Number((await database.firstRow("SELECT COUNT(*) AS count FROM membership_payments WHERE renewal_id = ?", [renewalId]))?.count)).toBe(1);
    expect(Number((await database.firstRow("SELECT COUNT(*) AS count FROM admin_audit_logs WHERE action = 'Recorded payment' AND target_id = ?", [String(renewalId)]))?.count)).toBe(1);

    const completionRequest = () => new Request(`https://example.test/api/admin/renewals/${renewalId}/complete`, {
      method: "POST",
      headers: { Authorization: authorization },
    });
    const completionResults = await Promise.allSettled([
      handleAdminRenewalRoutes(completionRequest(), `admin/renewals/${renewalId}/complete`),
      handleAdminRenewalRoutes(completionRequest(), `admin/renewals/${renewalId}/complete`),
    ]);
    oneWinnerOneConflict(completionResults);
    expect(await database.firstRow("SELECT status FROM membership_renewals WHERE id = ?", [renewalId])).toMatchObject({ status: "completed" });
    expect(Number((await database.firstRow("SELECT COUNT(*) AS count FROM admin_audit_logs WHERE action = 'Completed renewal' AND target_id = ?", [String(renewalId)]))?.count)).toBe(1);
    expect(Number((await database.firstRow("SELECT COUNT(*) AS count FROM outbox_events WHERE event_key = ?", [`membership-renewal-completed:${renewalId}`]))?.count)).toBe(1);

    const cancellationInsert = await database.execute(
      `INSERT INTO membership_renewals(
        member_id, status, version, previous_case_id, previous_start_date, previous_end_date,
        renewal_start_date, renewal_end_date, tenure_months, payment_status, started_by
      ) VALUES (?, 'awaiting_payment', 2, ?, '2026-10-01', '2027-09-30', '2027-10-01', '', 12, 'pending', ?)`,
      [memberId, renewalId, Number(sa.id)],
    );
    const cancellationId = Number(cancellationInsert.lastInsertRowid);
    const cancellationRequest = () => new Request(`https://example.test/api/admin/renewals/${cancellationId}/cancel`, {
      method: "POST",
      headers: { Authorization: authorization, "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Concurrent cancellation test" }),
    });
    const cancellationResults = await Promise.allSettled([
      handleAdminRenewalRoutes(cancellationRequest(), `admin/renewals/${cancellationId}/cancel`),
      handleAdminRenewalRoutes(cancellationRequest(), `admin/renewals/${cancellationId}/cancel`),
    ]);
    oneWinnerOneConflict(cancellationResults);
    expect(await database.firstRow("SELECT status FROM membership_renewals WHERE id = ?", [cancellationId])).toMatchObject({ status: "cancelled" });
    expect(Number((await database.firstRow("SELECT COUNT(*) AS count FROM admin_audit_logs WHERE action = 'Cancelled renewal' AND target_id = ?", [String(cancellationId)]))?.count)).toBe(1);
    database.getDatabase().close();
  }, 20_000);
});
