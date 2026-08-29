import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

const primaryEmail = "arorasaksham88@gmail.com";
const primaryName = "Saksham Arora";
const legacyPassword = "saksham2381";
const temporaryDirectories: string[] = [];

const configureFreshDatabase = async () => {
  const directory = await mkdtemp(join(tmpdir(), "gnsrl-v35-primary-sa-"));
  temporaryDirectories.push(directory);
  vi.stubEnv("GNSRL_LOCAL_DATABASE_URL", `file:${join(directory, "database.db")}`);
  vi.stubEnv("GNSRL_PRIMARY_SUPER_ADMIN_EMAIL", "");
  vi.stubEnv("TOKEN_SECRET", "primary-super-admin-bootstrap-test-secret");
};

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.resetModules();
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("deployable Primary Super Admin bootstrap", () => {
  test("a fresh database creates the protected Saksham identity and accepts the supplied legacy login", async () => {
    await configureFreshDatabase();

    const database = await import("../../backend/vercel/database");
    const { verifyPassword } = await import("../../backend/vercel/security");
    const { handleAuthRoutes } = await import("../../backend/vercel/authRoutes");
    await database.prepareDatabase();

    const primary = await database.firstRow(
      "SELECT * FROM admin_users WHERE sa_slot = 'primary'",
    );
    expect(primary).toMatchObject({
      username: primaryEmail,
      full_name: primaryName,
      display_name: primaryName,
      is_active: 1,
      is_super_admin: 1,
      sa_slot: "primary",
      force_password_change: 1,
      invitation_status: "active",
      primary_email_verified: 1,
    });
    expect(verifyPassword(legacyPassword, String(primary?.password_hash))).toBe(true);

    const login = await handleAuthRoutes(new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: primaryEmail, password: legacyPassword }),
    }), "auth/login");
    expect(login?.status).toBe(200);
    const { token } = await login!.json() as { token?: string };
    expect(token).toEqual(expect.any(String));

    const me = await handleAuthRoutes(new Request("http://localhost/api/admin/me", {
      headers: { authorization: `Bearer ${token}` },
    }), "admin/me");
    expect(await me!.json()).toMatchObject({
      username: primaryEmail,
      full_name: primaryName,
      is_super_admin: true,
      sa_slot: "primary",
      force_password_change: true,
    });
    const logout = await handleAuthRoutes(new Request("http://localhost/api/auth/logout", {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    }), "auth/logout");
    expect(logout?.status).toBe(200);

    database.getDatabase().close();
  }, 20_000);

  test("restart seeding is idempotent and never overwrites an already-bound Primary SA", async () => {
    await configureFreshDatabase();

    const firstRuntime = await import("../../backend/vercel/database");
    const { hashPassword } = await import("../../backend/vercel/security");
    await firstRuntime.prepareDatabase();
    const original = await firstRuntime.firstRow("SELECT id FROM admin_users WHERE sa_slot = 'primary'");
    const existingPassword = "Existing#1234Owner";
    const existingHash = hashPassword(existingPassword);
    await firstRuntime.execute(
      `UPDATE admin_users
       SET username = ?, full_name = ?, display_name = ?, password_hash = ?, force_password_change = 0
       WHERE id = ?`,
      ["existing.owner@example.test", "Existing Owner", "Existing Owner", existingHash, Number(original?.id)],
    );
    const adminCount = Number((await firstRuntime.firstRow("SELECT COUNT(*) AS count FROM admin_users"))?.count);
    firstRuntime.getDatabase().close();

    vi.resetModules();
    const restartedRuntime = await import("../../backend/vercel/database");
    const { verifyPassword } = await import("../../backend/vercel/security");
    await restartedRuntime.prepareDatabase();
    await restartedRuntime.prepareDatabase();

    const primaryRows = await restartedRuntime.rows("SELECT * FROM admin_users WHERE sa_slot = 'primary'");
    expect(primaryRows).toHaveLength(1);
    expect(primaryRows[0]).toMatchObject({
      id: original?.id,
      username: "existing.owner@example.test",
      full_name: "Existing Owner",
      display_name: "Existing Owner",
      password_hash: existingHash,
      force_password_change: 0,
    });
    expect(verifyPassword(existingPassword, String(primaryRows[0].password_hash))).toBe(true);
    expect(await restartedRuntime.firstRow(
      "SELECT id FROM admin_users WHERE LOWER(username) = LOWER(?) OR LOWER(secondary_email) = LOWER(?)",
      [primaryEmail, primaryEmail],
    )).toBeUndefined();
    expect(Number((await restartedRuntime.firstRow("SELECT COUNT(*) AS count FROM admin_users"))?.count)).toBe(adminCount);

    restartedRuntime.getDatabase().close();
  }, 20_000);
});
