import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ authorize: vi.fn() }));

vi.mock("../../backend/vercel/security", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../backend/vercel/security")>(),
  authorize: mocks.authorize,
}));

import { handleAdminContentPlacementRoutes } from "../../backend/vercel/adminContentPlacementRoutes";
import { handlePublicRoutes } from "../../backend/vercel/publicRoutes";
import * as database from "../../backend/vercel/database";

const temporaryDirectories: string[] = [];
const placementRequest = (method: string, path: string, body?: Record<string, unknown>) => new Request(
  `https://example.test/api/${path}`,
  {
    method,
    headers: { "Content-Type": "application/json", "X-GNSRL-Timezone": "Asia/Kolkata" },
    body: body === undefined ? undefined : JSON.stringify(body),
  },
);

afterEach(async () => {
  database.getDatabase().close();
  vi.unstubAllEnvs();
  mocks.authorize.mockReset();
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("Library placement movement", () => {
  test("moves documents in both directions at capacity and keeps Search List available", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gnsrl-library-placement-"));
    temporaryDirectories.push(directory);
    vi.stubEnv("GNSRL_LOCAL_DATABASE_URL", `file:${join(directory, "database.db")}`);
    await database.prepareDatabase();

    const primary = (await database.firstRow(
      "SELECT id, username, full_name FROM admin_users WHERE sa_slot = 'primary'",
    ))!;
    mocks.authorize.mockResolvedValue({
      id: Number(primary.id),
      username: String(primary.username),
      full_name: String(primary.full_name),
      roles: ["Content Publisher"],
      permissions: ["content.library.view", "content.library.publish", "content.library.manage_placement"],
      approval_scopes: ["publications"],
      session_id: "library-placement-session",
      is_super_admin: false,
      is_master_admin: false,
    });

    const publications = await database.rows(
      "SELECT id FROM content_entries WHERE kind = 'publication' ORDER BY id LIMIT 8",
    );
    expect(publications).toHaveLength(8);
    const ids = publications.map((row) => Number(row.id));
    const [currentA, currentB, currentC, currentD, latestA, latestB, latestC, latestD] = ids;
    await database.execute("DELETE FROM content_placements WHERE content_id IN (SELECT id FROM content_entries WHERE kind = 'publication')");
    for (const [index, id] of ids.slice(0, 4).entries()) {
      await database.execute(
        "INSERT INTO content_placements(content_id, surface, position, created_by) VALUES (?, 'library.current', ?, ?)",
        [id, index + 1, Number(primary.id)],
      );
    }
    for (const [index, id] of ids.slice(4).entries()) {
      await database.execute(
        "INSERT INTO content_placements(content_id, surface, position, created_by) VALUES (?, 'library.latest', ?, ?)",
        [id, index + 1, Number(primary.id)],
      );
    }
    for (let index = 1; index <= 10; index += 1) {
      await database.execute(
        `INSERT INTO content_entries(
          kind, slug, header, is_published, is_searchable, workflow_status, published_at
        ) VALUES ('publication', ?, ?, 1, 1, 'live', ?)`,
        [`library-search-${index}`, `Library Search ${index}`, `2026-09-${String(index).padStart(2, "0")}`],
      );
    }

    await expect(handleAdminContentPlacementRoutes(
      placementRequest("POST", `admin/content-placements/${currentA}`, { section: "latest_research" }),
      `admin/content-placements/${currentA}`,
    )).rejects.toMatchObject({ status: 409, message: "Section full: select an item to replace or cancel" });

    const toLatest = await handleAdminContentPlacementRoutes(
      placementRequest("POST", `admin/content-placements/${currentA}`, {
        section: "latest_research",
        replace_item_id: latestA,
      }),
      `admin/content-placements/${currentA}`,
    );
    expect(toLatest?.status).toBe(200);

    const fillCurrent = await handleAdminContentPlacementRoutes(
      placementRequest("POST", `admin/content-placements/${latestA}`, { section: "current_research" }),
      `admin/content-placements/${latestA}`,
    );
    expect(fillCurrent?.status).toBe(200);

    const backToCurrent = await handleAdminContentPlacementRoutes(
      placementRequest("POST", `admin/content-placements/${latestB}`, {
        section: "current_research",
        replace_item_id: currentB,
      }),
      `admin/content-placements/${latestB}`,
    );
    expect(backToCurrent?.status).toBe(200);

    const refillLatest = await handleAdminContentPlacementRoutes(
      placementRequest("POST", `admin/content-placements/${currentB}`, { section: "latest_research" }),
      `admin/content-placements/${currentB}`,
    );
    expect(refillLatest?.status).toBe(200);

    await handleAdminContentPlacementRoutes(
      placementRequest("POST", `admin/content-placements/${currentB}/earlier`),
      `admin/content-placements/${currentB}/earlier`,
    );
    await handleAdminContentPlacementRoutes(
      placementRequest("DELETE", `admin/content-placements/${currentB}`),
      `admin/content-placements/${currentB}`,
    );

    const current = await database.rows(
      "SELECT content_id, position FROM content_placements WHERE surface = 'library.current' ORDER BY position",
    );
    const latest = await database.rows(
      "SELECT content_id, position FROM content_placements WHERE surface = 'library.latest' ORDER BY position",
    );
    expect(current.map((row) => Number(row.content_id))).toEqual([latestB, currentC, currentD, latestA]);
    expect(current.map((row) => Number(row.position))).toEqual([1, 2, 3, 4]);
    expect(latest.map((row) => Number(row.content_id))).toEqual([currentA, latestC, latestD]);
    expect(latest.map((row) => Number(row.position))).toEqual([1, 2, 3]);
    expect(await database.firstRow("SELECT id FROM content_placements WHERE content_id = ?", [currentB]))
      .toBeUndefined();
    expect(Number((await database.firstRow(
      `SELECT COUNT(*) AS count FROM content_entries
       WHERE kind = 'publication' AND is_published = 1 AND is_searchable = 1
         AND NOT EXISTS (SELECT 1 FROM content_placements WHERE content_placements.content_id = content_entries.id)`,
    ))?.count)).toBeGreaterThanOrEqual(1);

    const showcaseResponse = await handlePublicRoutes(
      new Request("https://example.test/api/public/content-showcase?kind=publication"),
      "public/content-showcase",
    );
    const showcase = await showcaseResponse?.json() as {
      current_research: { items: Array<{ id: number }> };
      latest_research: { items: Array<{ id: number }> };
    };
    expect(showcase.current_research.items.map((item) => item.id)).toEqual([latestB, currentC, currentD, latestA]);
    expect(showcase.latest_research.items.map((item) => item.id)).toEqual([currentA, latestC, latestD]);

    const searchResponse = await handlePublicRoutes(
      new Request("https://example.test/api/public/content?kind=publication&limit=100&search_list=true"),
      "public/content",
    );
    const searchItems = await searchResponse?.json() as Array<{ id: number }>;
    expect(searchItems).toHaveLength(8);
    const placedIds = new Set([...current, ...latest].map((row) => Number(row.content_id)));
    expect(searchItems.every((item) => !placedIds.has(item.id))).toBe(true);
  }, 30_000);
});
