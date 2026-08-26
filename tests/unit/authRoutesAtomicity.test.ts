import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  activeTransaction: false,
  authorize: vi.fn(),
  createToken: vi.fn(() => "signed-session-token"),
  execute: vi.fn(),
  executeBatch: vi.fn(),
  firstRow: vi.fn(),
  recordAudit: vi.fn(),
  rows: vi.fn(),
  withDatabaseTransaction: vi.fn(),
}));

vi.mock("../../backend/vercel/database", () => ({
  execute: mocks.execute,
  executeBatch: mocks.executeBatch,
  firstRow: mocks.firstRow,
  numberValue: (value: unknown) => Number(value ?? 0),
  rows: mocks.rows,
  stringValue: (value: unknown) => String(value ?? ""),
  withDatabaseTransaction: mocks.withDatabaseTransaction,
}));

vi.mock("../../backend/vercel/security", () => ({
  assertSecurityReady: vi.fn(),
  authorize: mocks.authorize,
  createToken: mocks.createToken,
  verifyPassword: vi.fn(() => true),
}));

vi.mock("../../backend/vercel/auditLog", () => ({ recordAudit: mocks.recordAudit }));

import { handleAuthRoutes } from "../../backend/vercel/authRoutes";

const admin = { id: 7, username: "admin@example.test", full_name: "Admin User", password_hash: "encoded" };

describe("atomic authentication session Audit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.activeTransaction = false;
    mocks.withDatabaseTransaction.mockImplementation(async (work: () => Promise<unknown>) => {
      mocks.activeTransaction = true;
      try { return await work(); } finally { mocks.activeTransaction = false; }
    });
    mocks.execute.mockImplementation(async () => {
      expect(mocks.activeTransaction).toBe(true);
      return { rowsAffected: 1 } as never;
    });
    mocks.executeBatch.mockImplementation(async () => {
      expect(mocks.activeTransaction).toBe(true);
      return [] as never;
    });
    mocks.recordAudit.mockImplementation(async () => {
      expect(mocks.activeTransaction).toBe(true);
    });
  });

  test("creates a login session and its successful sign-in Audit in the same transaction", async () => {
    mocks.firstRow.mockResolvedValueOnce(admin as never);
    mocks.rows.mockResolvedValueOnce([] as never);
    const response = await handleAuthRoutes(new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: admin.username, password: "Strong!1234" }),
    }), "auth/login");

    expect(await response?.json()).toEqual({ token: "signed-session-token" });
    expect(mocks.withDatabaseTransaction).toHaveBeenCalledOnce();
    expect(mocks.executeBatch).toHaveBeenCalledOnce();
    expect(mocks.recordAudit).toHaveBeenCalledWith(expect.objectContaining({ id: 7 }), expect.objectContaining({ action: "Signed in" }));
  });

  test("terminates logout session and records sign-out in the same transaction", async () => {
    mocks.authorize.mockResolvedValueOnce({ ...admin, session_id: "session-7" } as never);
    const response = await handleAuthRoutes(new Request("http://localhost/api/auth/logout", {
      method: "POST",
      headers: { Authorization: "Bearer token" },
    }), "auth/logout");

    expect(await response?.json()).toEqual({ status: "logged_out" });
    expect(mocks.execute).toHaveBeenCalledWith(expect.stringContaining("UPDATE admin_sessions SET ended_at"), ["session-7"]);
    expect(mocks.recordAudit).toHaveBeenCalledWith(expect.objectContaining({ id: 7 }), expect.objectContaining({ action: "Signed out" }));
  });

  test("does not return a successful login when the Audit write fails", async () => {
    mocks.firstRow.mockResolvedValueOnce(admin as never);
    mocks.rows.mockResolvedValueOnce([] as never);
    mocks.recordAudit.mockRejectedValueOnce(new Error("forced Audit failure"));

    await expect(handleAuthRoutes(new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: admin.username, password: "Strong!1234" }),
    }), "auth/login")).rejects.toThrow("forced Audit failure");
  });
});
