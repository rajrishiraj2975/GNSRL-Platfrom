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

describe("numbered database migrations", () => {
  test("a fresh database and a restarted existing database both initialize", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gnsrl-v35-migration-"));
    temporaryDirectories.push(directory);
    vi.stubEnv("GNSRL_LOCAL_DATABASE_URL", `file:${join(directory, "database.db")}`);
    vi.stubEnv("GNSRL_BOOTSTRAP_ADMIN_EMAIL", "migration.sa@gnsrl.test");
    vi.stubEnv("GNSRL_BOOTSTRAP_ADMIN_PASSWORD", "Migration#12345678");
    vi.stubEnv("GNSRL_BOOTSTRAP_ADMIN_NAME", "Migration Super Admin");

    const firstRuntime = await import("../../backend/vercel/database");
    await expect(firstRuntime.prepareDatabase()).resolves.toBeUndefined();
    const applied = await firstRuntime.rows("SELECT id FROM schema_migrations ORDER BY id");
    expect(applied.map((row) => String(row.id))).toEqual(["0001", "0002", "0003", "0004", "0005", "0006", "0007", "0008"]);
    expect(await firstRuntime.firstRow("SELECT sa_slot, force_password_change FROM admin_users WHERE username = ?", ["migration.sa@gnsrl.test"]))
      .toMatchObject({ sa_slot: "primary", force_password_change: 1 });
    const adminPermissions = JSON.parse(String((await firstRuntime.firstRow("SELECT permissions_json FROM roles WHERE name = 'Admin'"))?.permissions_json));
    const membershipApproverPermissions = JSON.parse(String((await firstRuntime.firstRow("SELECT permissions_json FROM roles WHERE name = 'Membership Approver'"))?.permissions_json));
    expect(adminPermissions).toEqual(expect.arrayContaining(["membership.form.manage", "membership.id.configure"]));
    expect(membershipApproverPermissions).toEqual(expect.arrayContaining([
      "membership.member.edit",
      "membership.profile.manage_visibility",
      "membership.profile.approve",
      "access.password_reset.review",
    ]));
    const marketNews = await firstRuntime.rows(
      "SELECT slug, external_url, source_name FROM content_entries WHERE kind = 'insight' AND content_type = 'news' AND news_origin = 'market' ORDER BY published_at DESC",
    );
    expect(marketNews).toHaveLength(4);
    expect(marketNews.every((row) => String(row.external_url).startsWith("https://") && Boolean(String(row.source_name)))).toBe(true);
    await firstRuntime.execute(
      "INSERT INTO roles(name, description, permissions_json) VALUES ('Legacy Contact Responder', '', '[\"contact.enquiry.reply\"]')",
    );
    await firstRuntime.execute(
      "INSERT INTO content_entries(kind, slug, header) VALUES ('insight', 'retired-explore-placement', 'Retired Explore Placement')",
    );
    const retiredExplore = await firstRuntime.firstRow("SELECT id FROM content_entries WHERE slug = 'retired-explore-placement'");
    await firstRuntime.execute(
      "INSERT INTO content_placements(content_id, surface, position) VALUES (?, 'insights.explore', 1)",
      [Number(retiredExplore?.id)],
    );
    await firstRuntime.execute("DELETE FROM schema_migrations WHERE id = '0006'");
    await firstRuntime.execute("DELETE FROM schema_migrations WHERE id = '0007'");
    firstRuntime.getDatabase().close();

    vi.resetModules();
    const restartedRuntime = await import("../../backend/vercel/database");
    await expect(restartedRuntime.prepareDatabase()).resolves.toBeUndefined();
    expect(Number((await restartedRuntime.firstRow("SELECT COUNT(*) AS count FROM admin_users"))?.count)).toBe(13);
    const responderPermissions = JSON.parse(String((await restartedRuntime.firstRow("SELECT permissions_json FROM roles WHERE name = 'Legacy Contact Responder'"))?.permissions_json));
    expect(responderPermissions).toEqual(["contact.enquiry.view", "contact.enquiry.reply"]);
    expect(Number((await restartedRuntime.firstRow("SELECT COUNT(*) AS count FROM content_placements WHERE surface = 'insights.explore'"))?.count)).toBe(0);
    expect(await restartedRuntime.firstRow("SELECT is_published, is_searchable FROM content_entries WHERE slug = 'retired-explore-placement'"))
      .toMatchObject({ is_published: 1, is_searchable: 1 });
    restartedRuntime.getDatabase().close();
  }, 15_000);
});
