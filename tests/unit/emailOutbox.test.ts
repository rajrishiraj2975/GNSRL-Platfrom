import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const providerMocks = vi.hoisted(() => ({ createTransport: vi.fn() }));
vi.mock("nodemailer", () => ({ default: { createTransport: providerMocks.createTransport } }));

vi.mock("../../backend/vercel/database", () => ({
  execute: vi.fn(),
  executeBatch: vi.fn(),
  firstRow: vi.fn(),
  rows: vi.fn(),
  stringValue: (value: unknown) => String(value ?? ""),
}));

import { execute, executeBatch, firstRow, rows } from "../../backend/vercel/database";
import {
  processEmailDeliveries,
  processEmailOutbox,
  queueEmailWorkflow,
} from "../../backend/vercel/emailOutbox";
import { encryptEmailCredential } from "../../backend/vercel/emailDeliverySettings";

const mockedExecute = vi.mocked(execute);
const mockedExecuteBatch = vi.mocked(executeBatch);
const mockedFirstRow = vi.mocked(firstRow);
const mockedRows = vi.mocked(rows);
const indexedArgs = (value: unknown): readonly unknown[] => Array.isArray(value) ? value : [];
const failedEventUpdate = () => mockedExecute.mock.calls.find(([sql]) => sql.includes("SET status = 'failed', last_error = ?"));

const outboxEvent = (payload: Record<string, unknown>, eventKey = "event-key-1") => ({
  id: 41,
  event_key: eventKey,
  payload_json: JSON.stringify(payload),
});

describe("E-mail outbox safeguards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedExecute.mockResolvedValue({ rowsAffected: 1 } as never);
    mockedExecuteBatch.mockResolvedValue([] as never);
    mockedRows.mockResolvedValue([] as never);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test("uses an explicit event key with an idempotent outbox insert", async () => {
    const values = {
      full_name: "Ada Member",
      membership_id: "GNSRL-100",
      membership_start_date: "2026-09-01",
    };

    await queueEmailWorkflow("membership_approved", "ada@example.test", values, {
      eventKey: "membership-approved:GNSRL-100",
      availableAt: "2026-09-01T08:00:00.000Z",
    });
    await queueEmailWorkflow("membership_approved", "ada@example.test", values, {
      eventKey: "membership-approved:GNSRL-100",
      availableAt: "2026-09-01T08:00:00.000Z",
    });

    expect(mockedExecute).toHaveBeenCalledTimes(2);
    for (const [sql, args] of mockedExecute.mock.calls) {
      const values = indexedArgs(args);
      expect(sql).toContain("INSERT OR IGNORE INTO outbox_events");
      expect(values[0]).toBe("membership-approved:GNSRL-100");
      expect(values[1]).toBe("ada@example.test");
      expect(values[3]).toBe("2026-09-01T08:00:00.000Z");
    }
  });

  test("fails a standard workflow event before materialization when required values are missing", async () => {
    mockedRows.mockResolvedValueOnce([outboxEvent({
      messageType: "admin_access_invitation",
      recipient: "admin@example.test",
      values: { full_name: "New Admin" },
    })] as never);

    await expect(processEmailOutbox()).resolves.toBe(0);

    expect(mockedFirstRow).not.toHaveBeenCalled();
    const failedUpdate = failedEventUpdate();
    const failedArgs = indexedArgs(failedUpdate?.[1]);
    expect(failedUpdate).toBeDefined();
    expect(failedArgs[0]).toEqual(expect.stringContaining("Email workflow payload is missing"));
    expect(failedArgs[0]).toEqual(expect.stringContaining("password_setup_url"));
    expect(failedArgs[0]).toEqual(expect.stringContaining("membership_id"));
    expect(failedArgs[1]).toBe(41);
  });

  test("validates protected Audit and password-reset workflow values", async () => {
    mockedRows.mockResolvedValueOnce([outboxEvent({
      messageType: "audit_archive",
      recipient: "sa@example.test",
      values: { full_name: "Primary SA", deleted_by: "Primary SA" },
    })] as never);

    await expect(processEmailOutbox()).resolves.toBe(0);

    expect(mockedFirstRow).not.toHaveBeenCalled();
    const failedUpdate = failedEventUpdate();
    const failedArgs = indexedArgs(failedUpdate?.[1]);
    expect(failedArgs[0]).toEqual(expect.stringContaining("archive_link"));
    expect(failedArgs[0]).toEqual(expect.stringContaining("deleted_at"));
  });

  test("never completes a protected workflow when its mandatory template is unavailable", async () => {
    mockedRows.mockResolvedValueOnce([outboxEvent({
      messageType: "admin_password_reset",
      recipient: "admin@example.test",
      values: {
        full_name: "Admin User",
        password_reset_url: "https://example.test/reset",
        link_expiry: "60 minutes",
      },
    })] as never);
    mockedFirstRow.mockResolvedValueOnce(undefined as never);

    await expect(processEmailOutbox()).resolves.toBe(0);

    expect(mockedFirstRow).toHaveBeenCalledWith(expect.stringContaining("? = 1 OR"), ["admin_password_reset", 1]);
    expect(mockedExecute).toHaveBeenCalledWith(
      expect.stringContaining("status = 'failed'"),
      [expect.stringContaining("Mandatory E-mail workflow template is unavailable"), 41],
    );
    expect(mockedExecute).not.toHaveBeenCalledWith(expect.stringContaining("status = 'completed'"), expect.anything());
  });

  test("materializes the mandatory Audit archive independently of activation controls", async () => {
    mockedRows.mockResolvedValueOnce([outboxEvent({
      messageType: "audit_archive",
      recipient: "sa@example.test",
      values: {
        full_name: "Primary SA",
        deleted_by: "Primary SA",
        record_count: "4",
        archive_link: "https://example.test/archive",
        archive_format: "Protected ZIP link",
        deleted_at: "26 Aug 2026",
      },
    })] as never);
    mockedFirstRow.mockResolvedValueOnce({
      id: 8,
      subject: "Mandatory archive",
      content: "Archive {archive_link}",
      delay_minutes: 600,
      system_sender: "mail@example.test",
      system_sender_name: "GNSRL",
    } as never);

    await expect(processEmailOutbox()).resolves.toBe(1);
    expect(mockedFirstRow).toHaveBeenCalledWith(expect.stringContaining("? = 1 OR"), ["audit_archive", 1]);
    const deliveryInsert = mockedExecute.mock.calls.find(([sql]) => sql.includes("INSERT OR IGNORE INTO email_delivery_logs"));
    expect(indexedArgs(deliveryInsert?.[1])[5]).toBe("queued");
  });

  test("queues member deactivation immediately even when an old template delay is saved", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-30T12:00:00.000Z"));
    mockedRows.mockResolvedValueOnce([outboxEvent({
      messageType: "membership_deactivated",
      recipient: "member@example.test",
      values: {
        full_name: "Deactivated Member",
        membership_id: "GNSRL-200",
        deactivation_reason: "Requested by member",
      },
    }, "membership-deactivated:GNSRL-200")] as never);
    mockedFirstRow.mockResolvedValueOnce({
      id: 9,
      subject: "Membership status · {membership_id}",
      content: "Dear {full_name}, your membership was deactivated.",
      delay_minutes: 600,
      system_sender: "mail@example.test",
      system_sender_name: "GNSRL",
    } as never);

    await expect(processEmailOutbox()).resolves.toBe(1);

    const deliveryInsert = mockedExecute.mock.calls.find(([sql]) => sql.includes("INSERT OR IGNORE INTO email_delivery_logs"));
    const args = indexedArgs(deliveryInsert?.[1]);
    expect(args[5]).toBe("queued");
    expect(args[6]).toBe("2026-08-30T12:00:00.000Z");
    expect(args[7]).toBe("membership-deactivated:GNSRL-200");
  });

  test("rejects unregistered workflow types instead of silently completing them", async () => {
    mockedRows.mockResolvedValueOnce([outboxEvent({
      messageType: "unregistered_flow",
      recipient: "admin@example.test",
      values: { full_name: "Admin" },
    })] as never);

    await expect(processEmailOutbox()).resolves.toBe(0);

    const failedUpdate = failedEventUpdate();
    expect(indexedArgs(failedUpdate?.[1])[0]).toEqual(expect.stringContaining("not registered"));
  });

  test("removes unresolved optional variables and carries the event key into delivery idempotency", async () => {
    mockedRows.mockResolvedValueOnce([outboxEvent({
      messageType: "membership_approved",
      recipient: "ada@example.test",
      values: {
        full_name: "Ada Member",
        membership_id: "GNSRL-100",
        membership_start_date: "2026-09-01T09:30:00.000Z",
        membership_end_date: "2026-08-29T15:19:11.115Z",
      },
    }, "membership-approved:GNSRL-100")] as never);
    mockedFirstRow.mockResolvedValueOnce({
      id: 7,
      subject: "Welcome {full_name} {registration_email}",
      content: "Membership {membership_id} starts {membership_start_date} and ends {membership_end_date}.",
      delay_minutes: 0,
      sender_email: "legacy@example.test",
      system_sender_name: "GNSRL",
      system_sender: "mail@example.test",
      system_reply_to: "reply@example.test",
    } as never);

    await expect(processEmailOutbox()).resolves.toBe(1);

    const deliveryInsert = mockedExecute.mock.calls.find(([sql]) => sql.includes("INSERT OR IGNORE INTO email_delivery_logs"));
    expect(deliveryInsert).toBeDefined();
    const args = indexedArgs(deliveryInsert?.[1]);
    expect(args[2]).toBe("GNSRL <mail@example.test>");
    expect(args[3]).toBe("Welcome Ada Member ");
    expect(args[4]).toBe("Membership GNSRL-100 starts 2026-09-01 and ends 2026-08-29.");
    expect(String(args[3])).not.toContain("{");
    expect(String(args[4])).not.toContain("{");
    expect(args[7]).toBe("membership-approved:GNSRL-100");
    expect(args[9]).toBe("reply@example.test");
    expect(mockedExecute).toHaveBeenCalledWith(
      expect.stringContaining("status = 'completed'"),
      [41],
    );
  });

  test("forwards the persisted idempotency key to the delivery provider", async () => {
    vi.stubEnv("RESEND_API_KEY", "test-provider-key");
    mockedRows.mockResolvedValueOnce([{
      id: 9,
      recipient: "ada@example.test",
      sender_email: "GNSRL <mail@example.test>",
      subject: "Subject",
      content: "Body",
      idempotency_key: "membership-approved:GNSRL-100",
      attachments_json: "[]",
      reply_to_email: "reply@example.test",
      attempt_count: 0,
    }] as never);
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      void input;
      void init;
      return Response.json({ id: "provider-message-9" }, { status: 202 });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(processEmailDeliveries()).resolves.toBe(1);

    expect(fetchMock).toHaveBeenCalledWith("https://api.resend.com/emails", expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({
        "Idempotency-Key": "membership-approved:GNSRL-100",
      }),
    }));
    const request = fetchMock.mock.calls[0]?.[1];
    expect(JSON.parse(String(request?.body))).toMatchObject({
      from: "GNSRL <mail@example.test>",
      to: ["ada@example.test"],
      reply_to: "reply@example.test",
    });
    expect(mockedExecute).toHaveBeenCalledWith(
      expect.stringContaining("status = 'accepted'"),
      ["provider-message-9", 9],
    );
  });

  test("stores only a fixed safe SMTP failure when Nodemailer reflects secrets", async () => {
    vi.stubEnv("EMAIL_CREDENTIAL_ENCRYPTION_KEY", "outbox-test-email-key-material-123456789");
    mockedRows.mockResolvedValueOnce([{
      id: 10,
      recipient: "ada@example.test",
      sender_email: "GNSRL <mail@example.test>",
      subject: "Subject",
      content: "Body",
      idempotency_key: "smtp-hostile-error-key",
      attachments_json: "[]",
      reply_to_email: "",
      attempt_count: 0,
    }] as never);
    mockedFirstRow.mockResolvedValueOnce({
      id: 1, provider: "gmail", smtp_host: "smtp.gmail.com", smtp_port: 587,
      smtp_security: "starttls", smtp_username: "secret-user@gmail.com",
      encrypted_credential: encryptEmailCredential("super-secret-app-password"),
    } as never);
    const hostile = Object.assign(
      new Error("super-secret-app-password for secret-user@gmail.com was rejected"),
      { code: "EAUTH", response: "super-secret-app-password" },
    );
    providerMocks.createTransport.mockReturnValue({
      sendMail: vi.fn(async () => { throw hostile; }), close: vi.fn(),
    });

    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(processEmailDeliveries()).resolves.toBe(0);

    const failure = mockedExecuteBatch.mock.calls.at(-1)?.[0]?.[0] as { args?: readonly unknown[] };
    expect(failure.args?.[0]).toBe("SMTP provider did not accept the E-mail (EAUTH)");
    expect(JSON.stringify(failure)).not.toContain("super-secret-app-password");
    expect(JSON.stringify(failure)).not.toContain("secret-user@gmail.com");
    expect(errorLog).toHaveBeenCalledWith("GNSRL automatic E-mail delivery failed", expect.objectContaining({
      deliveryId: 10,
      recipientDomain: "example.test",
      detail: "SMTP provider did not accept the E-mail (EAUTH)",
    }));
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("super-secret-app-password");
  });

  test("reclaims an outbox event after its fifteen-minute processing lease expires", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-01T12:00:00.000Z"));
    mockedRows.mockResolvedValueOnce([{
      ...outboxEvent({
        messageType: "membership_approved",
        recipient: "ada@example.test",
        values: {
          full_name: "Ada Member",
          membership_id: "GNSRL-100",
          membership_start_date: "2026-09-01",
        },
      }),
      status: "processing",
      attempt_count: 1,
      locked_at: "2026-09-01T11:44:59.000Z",
    }] as never);
    mockedFirstRow.mockResolvedValueOnce({
      id: 7,
      subject: "Welcome {full_name}",
      content: "Membership {membership_id} starts {membership_start_date}.",
      delay_minutes: 0,
      system_sender_name: "GNSRL",
      system_sender: "mail@example.test",
      system_reply_to: "",
    } as never);

    await expect(processEmailOutbox()).resolves.toBe(1);

    const cutoff = "2026-09-01T11:45:00.000Z";
    expect(mockedRows).toHaveBeenCalledWith(expect.stringContaining("status = 'processing'"), [cutoff, 50]);
    const claim = mockedExecute.mock.calls.find(([sql]) => sql.includes("attempt_count = attempt_count + 1"));
    expect(claim?.[1]).toEqual([41, cutoff]);
    expect(mockedExecute).toHaveBeenCalledWith(expect.stringContaining("locked_at = NULL"), [41]);
  });

  test("claims stale delivery work once and reuses the provider idempotency key", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-01T12:00:00.000Z"));
    vi.stubEnv("RESEND_API_KEY", "test-provider-key");
    mockedRows.mockResolvedValueOnce([{
      id: 9,
      status: "processing",
      recipient: "ada@example.test",
      sender_email: "GNSRL <mail@example.test>",
      subject: "Subject",
      content: "Body",
      idempotency_key: "stable-delivery-key",
      attachments_json: "[]",
      reply_to_email: "",
      attempt_count: 2,
      last_attempt_at: "2026-09-01T11:44:59.000Z",
    }] as never);
    const fetchMock = vi.fn(async () => new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(processEmailDeliveries()).resolves.toBe(1);

    const cutoff = "2026-09-01T11:45:00.000Z";
    expect(mockedRows).toHaveBeenCalledWith(expect.stringContaining("status = 'processing'"), [cutoff, 50]);
    const claim = mockedExecute.mock.calls.find(([sql]) => sql.includes("UPDATE email_delivery_logs SET status = 'processing'"));
    expect(claim?.[1]).toEqual([9, cutoff]);
    expect(fetchMock).toHaveBeenCalledWith("https://api.resend.com/emails", expect.objectContaining({
      headers: expect.objectContaining({ "Idempotency-Key": "stable-delivery-key" }),
    }));
  });

  test("moves expired maximum-attempt leases to a terminal failed state", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-01T12:00:00.000Z"));

    await expect(processEmailOutbox()).resolves.toBe(0);
    await expect(processEmailDeliveries()).resolves.toBe(0);

    const cutoff = "2026-09-01T11:45:00.000Z";
    expect(mockedExecute).toHaveBeenCalledWith(
      expect.stringContaining("Processing lease expired after maximum attempts"),
      [cutoff],
    );
    expect(mockedExecute).toHaveBeenCalledWith(
      expect.stringContaining("Delivery lease expired after maximum attempts"),
      [cutoff],
    );
  });
});
