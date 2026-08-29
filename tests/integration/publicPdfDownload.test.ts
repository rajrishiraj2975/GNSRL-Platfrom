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

describe("public GNSRL PDF downloads", () => {
  test("serves only published content as a branded PDF and never exposes its Word source", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gnsrl-public-pdf-"));
    temporaryDirectories.push(directory);
    vi.stubEnv("GNSRL_LOCAL_DATABASE_URL", `file:${join(directory, "database.db")}`);

    const database = await import("../../backend/vercel/database");
    const { handlePublicRoutes } = await import("../../backend/vercel/publicRoutes");
    await database.prepareDatabase();
    await database.execute(
      `INSERT INTO content_entries(
        kind, slug, header, description, content, document_url,
        is_published, workflow_status, authors_json
      ) VALUES (?, ?, ?, ?, ?, ?, 1, 'live', ?)`,
      [
        "publication",
        "public-pdf-test",
        "Public PDF Test",
        "<p>GNSRL abstract.</p>",
        "<h2>Findings</h2><p>Rendered content.</p><table><tr><th>Item</th><th>Result</th></tr><tr><td>Trust</td><td>Improved</td></tr></table>",
        "/private/original-manuscript.docx",
        JSON.stringify([{ id: "author-1", source: "external", name: "Dr Example", affiliation: "GNSRL" }]),
      ],
    );
    await database.execute(
      `INSERT INTO content_entries(kind, slug, header, document_url, is_published, workflow_status)
       VALUES ('program', 'private-pdf-test', 'Private PDF Test', '/private/source.docx', 0, 'draft')`,
    );

    const contentResponse = await handlePublicRoutes(
      new Request("http://localhost:3001/api/public/content/public-pdf-test"),
      "public/content/public-pdf-test",
    );
    const content = await contentResponse?.json();
    expect(content).toMatchObject({
      download_url: "/api/public/download/publication/public-pdf-test.pdf",
    });
    expect(content).not.toHaveProperty("document_url");

    const response = await handlePublicRoutes(
      new Request("http://localhost:3001/api/public/download/publication/public-pdf-test.pdf"),
      "public/download/publication/public-pdf-test.pdf",
    );
    const pdf = Buffer.from(await response!.arrayBuffer());
    expect(response?.status).toBe(200);
    expect(response?.headers.get("Content-Type")).toBe("application/pdf");
    expect(response?.headers.get("Content-Disposition")).toBe('attachment; filename="public-pdf-test.pdf"');
    expect(response?.headers.get("Cache-Control")).toContain("no-store");
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.toString("hex")).not.toContain(Buffer.from("original-manuscript.docx").toString("hex"));

    await expect(handlePublicRoutes(
      new Request("http://localhost:3001/api/public/download/program/private-pdf-test.pdf"),
      "public/download/program/private-pdf-test.pdf",
    )).rejects.toMatchObject({ status: 404 });
    database.getDatabase().close();
  }, 30_000);
});
