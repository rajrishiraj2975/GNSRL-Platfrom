import { createHash } from "node:crypto";
import JSZip from "jszip";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../../backend/vercel/database", () => ({
  executeBatch: vi.fn(),
  firstRow: vi.fn(),
  numberValue: (value: unknown) => Number(value ?? 0),
  rows: vi.fn(),
  stringValue: (value: unknown) => String(value ?? ""),
}));

vi.mock("../../backend/vercel/security", () => ({
  authorize: vi.fn(),
}));

import { handleAdminAuditRoutes } from "../../backend/vercel/adminAuditRoutes";
import { executeBatch, firstRow, rows } from "../../backend/vercel/database";
import { authorize } from "../../backend/vercel/security";

const mockedAuthorize = vi.mocked(authorize);
const mockedExecuteBatch = vi.mocked(executeBatch);
const mockedFirstRow = vi.mocked(firstRow);
const mockedRows = vi.mocked(rows);

const superAdmin = {
  id: 1,
  username: "primary.sa@example.test",
  full_name: "Primary SA",
  is_super_admin: true,
};

const auditRecord = (id: number) => ({
  id,
  actor_user_id: 7,
  actor_name: "Membership Admin",
  actor_email: "membership.admin@example.test",
  action: "Changed member",
  area: "Membership",
  summary: `Changed member #${id}`,
  http_method: "PUT",
  request_path: `admin/members/${id}`,
  target_id: String(id),
  status_code: 200,
  created_at: "2026-08-26 09:30:00",
  actor_timezone: "Asia/Kolkata",
});

type SqlStatement = { sql: string; args?: unknown[] };
const statementsFromBatch = () => mockedExecuteBatch.mock.calls[0]?.[0] as SqlStatement[];
const deletionRequest = (suffix = "") => new Request(`https://preview.gnsrl.test/api/admin/audit-logs${suffix}`, {
  method: "DELETE",
  headers: { "X-GNSRL-Timezone": "Asia/Kolkata" },
});

describe("Audit archive and deletion policy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("PUBLIC_SITE_URL", "https://preview.gnsrl.test");
    vi.stubEnv("AUDIT_EMAIL_ATTACHMENT_LIMIT_MB", "5");
    mockedAuthorize.mockResolvedValue(superAdmin as never);
    mockedExecuteBatch.mockResolvedValue([] as never);
  });

  afterEach(() => vi.unstubAllEnvs());

  test("creates a valid ZIP and notifies both occupied SA slots, including a pending Second SA", async () => {
    mockedFirstRow
      .mockResolvedValueOnce({ delete_locked_until: "", is_locked: 0 } as never)
      .mockResolvedValueOnce({ id: 9, summary: "Changed member #9" } as never);
    mockedRows
      .mockResolvedValueOnce([auditRecord(9)] as never)
      .mockResolvedValueOnce([
        { username: "primary.sa@example.test", full_name: "Primary SA", primary_email_verified: 1, sa_slot: "primary", is_active: 1 },
        { username: "second.sa@example.test", full_name: "Second SA", primary_email_verified: 1, sa_slot: "secondary", is_active: 0 },
      ] as never);

    const response = await handleAdminAuditRoutes(deletionRequest("/9"), "admin/audit-logs/9");

    expect(response?.status).toBe(200);
    const statements = statementsFromBatch();
    const archiveIndex = statements.findIndex(({ sql }) => sql.includes("INSERT INTO audit_archives"));
    const notificationIndices = statements
      .map(({ sql }, index) => sql.includes("INSERT INTO outbox_events") ? index : -1)
      .filter((index) => index >= 0);
    const deleteIndex = statements.findIndex(({ sql }) => sql.includes("DELETE FROM admin_audit_logs WHERE id"));
    expect(archiveIndex).toBe(0);
    expect(notificationIndices).toHaveLength(2);
    expect(notificationIndices.every((index) => index < deleteIndex)).toBe(true);
    expect(deleteIndex).toBeGreaterThan(archiveIndex);

    const archiveArgs = statements[archiveIndex].args ?? [];
    const storedHash = String(archiveArgs[0]);
    const archiveName = String(archiveArgs[1]);
    const archiveBase64 = String(archiveArgs[3]);
    expect(storedHash).toMatch(/^[a-f0-9]{64}$/);
    expect(archiveName).toMatch(/^gnsrl-audit-.+\.zip$/);
    expect(archiveArgs[4]).toBe(1);
    expect(archiveArgs[5]).toBe(1);

    const zip = await JSZip.loadAsync(archiveBase64, { base64: true });
    expect(Object.keys(zip.files)).toEqual(expect.arrayContaining([
      "audit-records.json",
      "audit-records.csv",
      "README.txt",
    ]));
    expect(JSON.parse(await zip.file("audit-records.json")!.async("string"))).toEqual([
      expect.objectContaining({ id: 9, area: "Membership", actor_timezone: "Asia/Kolkata" }),
    ]);

    const notifications = notificationIndices.map((index) => {
      const args = statements[index].args ?? [];
      return JSON.parse(String(args[4])) as Record<string, unknown>;
    });
    expect(notifications.map((payload) => payload.recipient)).toEqual([
      "primary.sa@example.test",
      "second.sa@example.test",
    ]);
    for (const payload of notifications) {
      expect(payload).toMatchObject({ messageType: "audit_archive" });
      const link = String((payload.values as Record<string, unknown>).archive_link);
      const plainToken = link.split("/").at(-1) ?? "";
      expect(link).toMatch(/^https:\/\/preview\.gnsrl\.test\/api\/audit-archives\//);
      expect(createHash("sha256").update(plainToken).digest("hex")).toBe(storedHash);
      expect(payload.attachments).toEqual([
        expect.objectContaining({ filename: archiveName, contentType: "application/zip" }),
      ]);
    }
  });

  test("fails closed without the protected Primary Super Admin archive recipient", async () => {
    mockedFirstRow
      .mockResolvedValueOnce({ delete_locked_until: "", is_locked: 0 } as never)
      .mockResolvedValueOnce({ id: 9, summary: "Changed member #9" } as never);
    mockedRows
      .mockResolvedValueOnce([auditRecord(9)] as never)
      .mockResolvedValueOnce([] as never);

    await expect(handleAdminAuditRoutes(deletionRequest("/9"), "admin/audit-logs/9"))
      .rejects.toMatchObject({ status: 409, message: expect.stringContaining("Primary Super Admin") });
    expect(mockedExecuteBatch).not.toHaveBeenCalled();
  });

  test("fails closed when an occupied SA slot has no verified communication E-mail", async () => {
    mockedFirstRow
      .mockResolvedValueOnce({ delete_locked_until: "", is_locked: 0 } as never)
      .mockResolvedValueOnce({ id: 9, summary: "Changed member #9" } as never);
    mockedRows
      .mockResolvedValueOnce([auditRecord(9)] as never)
      .mockResolvedValueOnce([
        { username: "primary.sa@example.test", full_name: "Primary SA", primary_email_verified: 1, sa_slot: "primary" },
        { username: "not-an-email", full_name: "Second SA", primary_email_verified: 0, sa_slot: "secondary" },
      ] as never);

    await expect(handleAdminAuditRoutes(deletionRequest("/9"), "admin/audit-logs/9"))
      .rejects.toMatchObject({ status: 409, message: expect.stringContaining("verified communication E-mail") });
    expect(mockedExecuteBatch).not.toHaveBeenCalled();
  });

  test("commits Clear All archive notifications, three-day lock, deletion and evidence in one batch", async () => {
    mockedFirstRow
      .mockResolvedValueOnce({ delete_locked_until: "", is_locked: 0 } as never)
      .mockResolvedValueOnce({ count: 2 } as never)
      .mockResolvedValueOnce({ value: "2026-08-29 10:00:00" } as never);
    mockedRows
      .mockResolvedValueOnce([auditRecord(4), auditRecord(5)] as never)
      .mockResolvedValueOnce([{ username: "primary.sa@example.test", full_name: "Primary SA", primary_email_verified: 1, sa_slot: "primary" }] as never);

    const response = await handleAdminAuditRoutes(deletionRequest(), "admin/audit-logs");
    const body = await response!.json() as Record<string, unknown>;

    expect(body).toMatchObject({
      status: "cleared",
      deleted_count: 2,
      delete_locked: true,
      delete_locked_until: "2026-08-29 10:00:00",
    });
    const statements = statementsFromBatch();
    const archiveIndex = statements.findIndex(({ sql }) => sql.includes("INSERT INTO audit_archives"));
    const notificationIndex = statements.findIndex(({ sql }) => sql.includes("INSERT INTO outbox_events"));
    const lockIndex = statements.findIndex(({ sql }) => sql.includes("UPDATE admin_audit_settings SET delete_locked_until"));
    const deleteIndex = statements.findIndex(({ sql }) => sql.trim() === "DELETE FROM admin_audit_logs");
    const evidenceIndex = statements.findIndex(({ sql }) => sql.includes("'Cleared audit log'"));
    expect([archiveIndex, notificationIndex, lockIndex, deleteIndex, evidenceIndex]).toEqual([0, 1, 2, 3, 4]);
    expect(statements[lockIndex].args).toEqual(["2026-08-29 10:00:00"]);
    expect(statements[evidenceIndex].args?.[3]).toEqual(expect.stringContaining("(2 records)"));
  });

  test("enforces an active deletion lock before reading or changing an Audit record", async () => {
    mockedFirstRow.mockResolvedValueOnce({
      delete_locked_until: "2026-08-29 10:00:00",
      is_locked: 1,
    } as never);

    await expect(handleAdminAuditRoutes(deletionRequest("/9"), "admin/audit-logs/9"))
      .rejects.toMatchObject({ status: 409, message: expect.stringContaining("locked until") });
    expect(mockedFirstRow).toHaveBeenCalledTimes(1);
    expect(mockedRows).not.toHaveBeenCalled();
    expect(mockedExecuteBatch).not.toHaveBeenCalled();
  });
});
