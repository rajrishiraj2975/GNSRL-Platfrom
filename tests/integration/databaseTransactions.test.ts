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

describe("request-scoped database transactions", () => {
  test("an Audit insert failure rolls back the preceding Admin business change", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gnsrl-audit-transaction-"));
    temporaryDirectories.push(directory);
    vi.stubEnv("GNSRL_LOCAL_DATABASE_URL", `file:${join(directory, "database.db")}`);

    const database = await import("../../backend/vercel/database");
    await database.prepareDatabase();
    await database.execute("UPDATE admin_ui_settings SET density = 'compact' WHERE id = 1");
    await database.execute(`CREATE TRIGGER reject_test_audit BEFORE INSERT ON admin_audit_logs
      BEGIN SELECT RAISE(ABORT, 'forced Audit failure'); END`);

    await expect(database.withDatabaseTransaction(async () => {
      await database.execute("UPDATE admin_ui_settings SET density = 'comfortable' WHERE id = 1");
      await database.execute(
        "INSERT INTO admin_audit_logs(action, area, summary) VALUES ('Updated', 'Settings', 'Test Audit')",
      );
    })).rejects.toThrow(/forced Audit failure/);

    expect(await database.firstRow("SELECT density FROM admin_ui_settings WHERE id = 1"))
      .toMatchObject({ density: "compact" });
    expect(Number((await database.firstRow("SELECT COUNT(*) AS count FROM admin_audit_logs"))?.count)).toBe(0);
    database.getDatabase().close();
  }, 30_000);

  test("Membership Form settings use the active audited request transaction", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gnsrl-membership-form-transaction-"));
    temporaryDirectories.push(directory);
    vi.stubEnv("GNSRL_LOCAL_DATABASE_URL", `file:${join(directory, "database.db")}`);

    const database = await import("../../backend/vercel/database");
    const siteDatabase = await import("../../backend/vercel/siteDatabase");
    await database.prepareDatabase();

    await database.withDatabaseTransaction(async () => {
      await siteDatabase.siteExecute(
        "UPDATE membership_form_settings SET title = ? WHERE id = 1",
        ["Membership Form transaction test"],
      );
      await database.execute(
        "INSERT INTO admin_audit_logs(action, area, summary) VALUES ('Updated', 'Membership Form', 'Saved')",
      );
    });

    expect(await siteDatabase.siteFirstRow("SELECT title FROM membership_form_settings WHERE id = 1"))
      .toMatchObject({ title: "Membership Form transaction test" });
    expect(Number((await database.firstRow("SELECT COUNT(*) AS count FROM admin_audit_logs"))?.count)).toBe(1);

    const { handlePublicRoutes } = await import("../../backend/vercel/publicRoutes");
    const publicResponse = await handlePublicRoutes(
      new Request("http://localhost/api/public/membership-form"),
      "public/membership-form",
    );
    expect(publicResponse?.status).toBe(200);
    expect(publicResponse?.headers.get("Cache-Control")).toBe("no-store, max-age=0");
    expect(await publicResponse?.json()).toMatchObject({ title: "Membership Form transaction test" });
    database.getDatabase().close();
  }, 30_000);
});
