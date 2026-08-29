import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { afterEach, describe, expect, test, vi } from "vitest";
import { migrations } from "../../backend/vercel/databaseMigrations";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.resetModules();
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("numbered database migrations", () => {
  test("upgrades a verified 0009 provider and legacy sent evidence without losing either", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gnsrl-email-0009-upgrade-"));
    temporaryDirectories.push(directory);
    const client = createClient({ url: `file:${join(directory, "database.db")}` });
    await client.execute("CREATE TABLE admin_users (id INTEGER PRIMARY KEY)");
    await client.execute("INSERT INTO admin_users(id) VALUES (9)");
    const migration0009 = migrations.find((migration) => migration.id === "0009")!;
    const migration0010 = migrations.find((migration) => migration.id === "0010")!;
    const migration0011 = migrations.find((migration) => migration.id === "0011")!;
    await client.batch(migration0009.statements!, "write");
    await client.execute(`CREATE TABLE email_delivery_logs (
      id INTEGER PRIMARY KEY, status TEXT NOT NULL, sent_at TEXT
    )`);
    await client.execute(
      "INSERT INTO email_delivery_logs(id, status, sent_at) VALUES (41, 'sent', '2026-08-28T12:30:00Z')",
    );
    await client.execute({
      sql: `UPDATE email_delivery_settings SET provider = 'outlook',
        smtp_host = 'smtp-mail.outlook.com', smtp_port = 587,
        smtp_security = 'starttls', smtp_username = 'member@outlook.com',
        encrypted_credential = ?, verification_status = 'verified',
        verified_at = '2026-08-28T12:00:00Z', updated_by = 9,
        updated_at = '2026-08-28T12:00:00Z' WHERE id = 1`,
      args: ["v1.fixture-iv.fixture-tag.fixture-ciphertext"],
    });

    await client.batch(migration0010.statements!, "write");
    await client.batch(migration0011.statements!, "write");

    const active = (await client.execute("SELECT * FROM email_delivery_active_settings WHERE id = 1")).rows[0];
    expect(active).toMatchObject({
      provider: "outlook",
      smtp_username: "member@outlook.com",
      encrypted_credential: "v1.fixture-iv.fixture-tag.fixture-ciphertext",
      candidate_updated_at: "2026-08-28T12:00:00Z",
      activated_by: 9,
    });
    expect((await client.execute("SELECT * FROM email_delivery_logs WHERE id = 41")).rows[0])
      .toMatchObject({
        status: "accepted",
        accepted_at: "2026-08-28T12:30:00Z",
        provider_message_id: "",
      });
    client.close();
  });

  test("a fresh database and a restarted existing database both initialize", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gnsrl-v35-migration-"));
    temporaryDirectories.push(directory);
    vi.stubEnv("GNSRL_LOCAL_DATABASE_URL", `file:${join(directory, "database.db")}`);

    const firstRuntime = await import("../../backend/vercel/database");
    await expect(firstRuntime.prepareDatabase()).resolves.toBeUndefined();
    const applied = await firstRuntime.rows("SELECT id, checksum FROM schema_migrations ORDER BY id");
    expect(applied.map((row) => String(row.id))).toEqual(["0001", "0002", "0003", "0004", "0005", "0006", "0007", "0008", "0009", "0010", "0011", "0012", "0013", "0014", "0015", "0016"]);
    expect(applied.find((row) => row.id === "0009")?.checksum)
      .toBe("74e65d2d7b212b1821cc6cc9a4b590ed7855afccedc63a3350d8a404de2c5bd9");
    expect(applied.find((row) => row.id === "0010")?.checksum)
      .toBe("93911bb4272b9a7cc9dce917370a2de32317d70db635d152c240da7b9d2a9f76");
    // Released migrations are immutable. This guard catches whitespace-only edits too,
    // because production databases compare the exact recorded checksum at startup.
    expect(applied.find((row) => row.id === "0014")?.checksum)
      .toBe("96706c0e56d6bb331ebe53d04fa68cefd527f7207289ba0b15a3a74d7f276ab8");
    expect(await firstRuntime.firstRow(
      "SELECT provider, smtp_host, smtp_port, smtp_security, encrypted_credential FROM email_delivery_settings WHERE id = 1",
    )).toMatchObject({
      provider: "resend", smtp_host: "", smtp_port: 587,
      smtp_security: "starttls", encrypted_credential: "",
    });
    expect(await firstRuntime.firstRow("SELECT id FROM email_delivery_active_settings WHERE id = 1"))
      .toBeUndefined();
    const deliveryColumns = await firstRuntime.rows("PRAGMA table_info(email_delivery_logs)");
    expect(deliveryColumns.map((column) => String(column.name))).toEqual(expect.arrayContaining([
      "accepted_at", "provider_message_id",
    ]));
    const contentColumns = await firstRuntime.rows("PRAGMA table_info(content_entries)");
    expect(contentColumns.map((column) => String(column.name))).toContain("authors_json");
    expect(await firstRuntime.firstRow("SELECT sa_slot, force_password_change FROM admin_users WHERE username = ?", ["arorasaksham88@gmail.com"]))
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
    const repairCandidates = await firstRuntime.rows(
      "SELECT id FROM content_entries WHERE kind = 'publication' ORDER BY id LIMIT 6",
    );
    expect(repairCandidates).toHaveLength(6);
    const [firstPublication, secondPublication, thirdPublication, fourthPublication, overflowPublication, stalePublication] = repairCandidates.map((row) => Number(row.id));
    await firstRuntime.execute(
      `UPDATE content_entries SET workflow_status = 'live', is_published = 1, is_searchable = 1
       WHERE id IN (?, ?, ?, ?, ?)`,
      [firstPublication, secondPublication, thirdPublication, fourthPublication, overflowPublication],
    );
    await firstRuntime.execute(
      "UPDATE content_entries SET workflow_status = 'deleted', is_published = 0 WHERE id = ?",
      [stalePublication],
    );
    await firstRuntime.execute(
      "INSERT INTO content_placements(content_id, surface, position) VALUES (?, 'library.current', 4)",
      [firstPublication],
    );
    await firstRuntime.execute(
      "INSERT INTO content_placements(content_id, surface, position) VALUES (?, 'library.current', 8)",
      [secondPublication],
    );
    await firstRuntime.execute(
      "INSERT INTO content_placements(content_id, surface, position) VALUES (?, 'library.current', 10)",
      [thirdPublication],
    );
    await firstRuntime.execute(
      "INSERT INTO content_placements(content_id, surface, position) VALUES (?, 'library.current', 12)",
      [fourthPublication],
    );
    await firstRuntime.execute(
      "INSERT INTO content_placements(content_id, surface, position) VALUES (?, 'library.current', 14)",
      [overflowPublication],
    );
    await firstRuntime.execute(
      "INSERT INTO content_placements(content_id, surface, position) VALUES (?, 'library.current', 16)",
      [stalePublication],
    );
    await firstRuntime.execute(
      "UPDATE system_email_settings SET sender_email = 'namrata@gnsrl.com' WHERE id = 1",
    );
    await firstRuntime.execute(
      "UPDATE email_message_templates SET sender_email = 'namrata@gnsrl.com'",
    );
    await firstRuntime.execute(
      `INSERT INTO email_delivery_logs(recipient, sender_email, subject, content, status)
       VALUES ('queued@example.test', 'namrata@gnsrl.com', 'Queued', 'Queued body', 'queued')`,
    );
    await firstRuntime.execute(
      `INSERT INTO email_delivery_logs(recipient, sender_email, subject, content, status)
       VALUES ('accepted@example.test', 'namrata@gnsrl.com', 'Accepted', 'Accepted body', 'accepted')`,
    );
    await firstRuntime.execute(
      "UPDATE email_message_templates SET delay_minutes = 600 WHERE message_type = 'membership_deactivated'",
    );
    await firstRuntime.execute(
      `INSERT INTO email_delivery_logs(template_id, recipient, sender_email, subject, content, status, scheduled_for)
       SELECT id, 'deactivation@example.test', 'namrata@gnsrl.com', 'Deactivated', 'Deactivated body', 'scheduled', '2099-01-01T00:00:00.000Z'
       FROM email_message_templates WHERE message_type = 'membership_deactivated' LIMIT 1`,
    );
    await firstRuntime.execute(
      `INSERT OR REPLACE INTO email_delivery_active_settings(
        id, provider, smtp_host, smtp_port, smtp_security, smtp_username,
        encrypted_credential, active_fingerprint, candidate_updated_at, activated_by, activated_at
      ) VALUES (1, 'gmail', 'smtp.gmail.com', 587, 'starttls', ?, 'fixture',
        'fixture-fingerprint', CURRENT_TIMESTAMP, NULL, CURRENT_TIMESTAMP)`,
      ["saksham@gnsrl.com"],
    );
    await firstRuntime.execute("DELETE FROM schema_migrations WHERE id = '0006'");
    await firstRuntime.execute("DELETE FROM schema_migrations WHERE id = '0007'");
    await firstRuntime.execute("DELETE FROM schema_migrations WHERE id = '0013'");
    await firstRuntime.execute("DELETE FROM schema_migrations WHERE id = '0014'");
    await firstRuntime.execute("DELETE FROM schema_migrations WHERE id = '0015'");
    await firstRuntime.execute("DELETE FROM schema_migrations WHERE id = '0016'");
    firstRuntime.getDatabase().close();

    vi.resetModules();
    const restartedRuntime = await import("../../backend/vercel/database");
    await expect(restartedRuntime.prepareDatabase()).resolves.toBeUndefined();
    expect(Number((await restartedRuntime.firstRow("SELECT COUNT(*) AS count FROM admin_users"))?.count)).toBe(13);
    const responderPermissions = JSON.parse(String((await restartedRuntime.firstRow("SELECT permissions_json FROM roles WHERE name = 'Legacy Contact Responder'"))?.permissions_json));
    expect(responderPermissions).toEqual(["contact.enquiry.view", "contact.enquiry.reply"]);
    expect(Number((await restartedRuntime.firstRow("SELECT COUNT(*) AS count FROM content_placements WHERE surface = 'insights.explore'"))?.count)).toBe(0);
    expect(await restartedRuntime.rows(
      "SELECT content_id, position FROM content_placements WHERE surface = 'library.current' ORDER BY position",
    )).toEqual([
      expect.objectContaining({ content_id: firstPublication, position: 1 }),
      expect.objectContaining({ content_id: secondPublication, position: 2 }),
      expect.objectContaining({ content_id: thirdPublication, position: 3 }),
      expect.objectContaining({ content_id: fourthPublication, position: 4 }),
    ]);
    expect(await restartedRuntime.firstRow(
      "SELECT id FROM content_placements WHERE content_id = ?",
      [overflowPublication],
    )).toBeUndefined();
    expect(await restartedRuntime.firstRow(
      "SELECT id FROM content_placements WHERE content_id = ?",
      [stalePublication],
    )).toBeUndefined();
    expect(await restartedRuntime.firstRow("SELECT is_published, is_searchable FROM content_entries WHERE slug = 'retired-explore-placement'"))
      .toMatchObject({ is_published: 1, is_searchable: 1 });
    expect(await restartedRuntime.firstRow("SELECT sender_email FROM system_email_settings WHERE id = 1"))
      .toMatchObject({ sender_email: "saksham@gnsrl.com" });
    expect(Number((await restartedRuntime.firstRow(
      "SELECT COUNT(*) AS count FROM email_message_templates WHERE sender_email = 'saksham@gnsrl.com'",
    ))?.count)).toBeGreaterThan(0);
    expect(await restartedRuntime.firstRow(
      "SELECT sender_email FROM email_delivery_logs WHERE recipient = 'queued@example.test'",
    )).toMatchObject({ sender_email: "saksham@gnsrl.com" });
    expect(await restartedRuntime.firstRow(
      "SELECT sender_email FROM email_delivery_logs WHERE recipient = 'accepted@example.test'",
    )).toMatchObject({ sender_email: "namrata@gnsrl.com" });
    expect(await restartedRuntime.firstRow(
      "SELECT delay_minutes FROM email_message_templates WHERE message_type = 'membership_deactivated'",
    )).toMatchObject({ delay_minutes: 0 });
    expect(await restartedRuntime.firstRow(
      "SELECT status, error_message FROM email_delivery_logs WHERE recipient = 'deactivation@example.test'",
    )).toMatchObject({ status: "queued", error_message: "" });
    restartedRuntime.getDatabase().close();
  }, 15_000);
});
