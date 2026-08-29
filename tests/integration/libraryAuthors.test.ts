import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

const actor = {
  id: 1,
  username: "sa@example.test",
  full_name: "Primary SA",
  roles: [],
  permissions: ["content.library.view", "content.library.create_edit"],
  approval_scopes: [],
  session_id: "session-1",
  is_super_admin: true,
  is_master_admin: true,
};

vi.mock("../../backend/vercel/security", () => ({
  authorize: vi.fn(async () => actor),
  authorizeAnyPermission: vi.fn(async () => actor),
  authorizePermission: vi.fn(async () => actor),
  requirePermission: vi.fn((user) => user),
}));

import { handleAdminContentRoutes } from "../../backend/vercel/adminContentRoutes";
import * as database from "../../backend/vercel/database";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  database.getDatabase().close();
  vi.unstubAllEnvs();
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("ordered Library authors", () => {
  test("saves member and external authors with their own affiliations", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gnsrl-library-authors-"));
    temporaryDirectories.push(directory);
    vi.stubEnv("GNSRL_LOCAL_DATABASE_URL", `file:${join(directory, "database.db")}`);
    await database.prepareDatabase();
    const category = await database.execute("INSERT INTO publication_categories(name) VALUES ('Research Article')");
    const member = (await database.firstRow(
      "SELECT id, full_name FROM members WHERE is_deleted = 0 AND is_active = 1 AND end_date >= date('now') ORDER BY id LIMIT 1",
    ))!;
    const memberName = String(member.full_name);
    const publicationAuthors = [
      { id: `member-${member.id}`, source: "member", member_id: Number(member.id), name: memberName, affiliation: "GNSRL" },
      { id: "external-1", source: "external", member_id: null, name: "Prof External", affiliation: "Example University" },
    ];

    const response = await handleAdminContentRoutes(new Request("https://example.test/api/admin/content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "publication",
        header: "A multi-author Library record",
        category_id: Number(category.lastInsertRowid),
        publication_mode: "hosted",
        document_url: "/uploads/library.docx",
        content: "<h2>Methods</h2><p>Method text.</p>",
        references_html: "",
        publication_authors: publicationAuthors,
      }),
    }), "admin/content");
    const saved = await response?.json();

    expect(response?.status).toBe(201);
    expect(saved).toMatchObject({
      author_name: `${memberName}; Prof External`,
      affiliations: `${memberName}: GNSRL\nProf External: Example University`,
      publication_authors: publicationAuthors,
      references_html: "",
    });
    const stored = await database.firstRow("SELECT authors_json, references_html FROM content_entries WHERE id = ?", [saved.id]);
    expect(JSON.parse(String(stored?.authors_json))).toEqual(publicationAuthors);
    expect(stored?.references_html).toBe("");
  }, 20_000);
});
