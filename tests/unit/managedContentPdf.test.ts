import { afterEach, describe, expect, test, vi } from "vitest";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { managedPdfBlocks } from "../../backend/vercel/managedContentPdfBlocks";
import { createManagedContentPdf } from "../../backend/vercel/managedContentPdf";
import { managedPdfImage } from "../../backend/vercel/managedContentPdfImages";

afterEach(() => vi.unstubAllGlobals());

describe("GNSRL managed-content PDF", () => {
  test("supplies portable font data instead of relying on host package aliases", async () => {
    const source = await readFile(
      new URL("../../backend/vercel/managedContentPdf.ts", import.meta.url),
      "utf8",
    );

    expect(source).toContain('from "./managedContentPdfFont"');
    expect(source).toContain("font: managedPdfFonts.regular");
    expect(source).toContain('registerFont("Helvetica"');
    expect(source).toContain('registerFont("Helvetica-Bold"');
    expect(source).toContain('registerFont("Helvetica-Oblique"');
    expect(source).toContain('from "./managedContentPdfLogo"');
    expect(source).toContain("decoratePages(doc, managedPdfBrandLogo)");
    expect(source).not.toContain('managedPdfImage("/images/shared/brand/gnsrl-primary-logo.png"');
  });

  test("loads public content images from the deployment origin when Vercel does not trace the file", async () => {
    const logo = await readFile(
      new URL("../../public/images/shared/brand/gnsrl-primary-logo.png", import.meta.url),
    );
    const fetchMock = vi.fn().mockResolvedValue(new Response(logo, {
      status: 200,
      headers: { "Content-Type": "image/png", "Content-Length": String(logo.length) },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const image = await managedPdfImage(
      "/images/not-traced-into-the-serverless-function.png",
      ["https://gnsrl-vercel-deployment-v01.vercel.app"],
    );

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "https://gnsrl-vercel-deployment-v01.vercel.app/images/not-traced-into-the-serverless-function.png",
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ redirect: "error" });
    expect(image.width).toBe(110);
    expect(image.height).toBe(111);
    expect(image.buffer.subarray(1, 4).toString()).toBe("PNG");
  });

  test("preserves document order, images, captions and table structure", () => {
    const blocks = managedPdfBlocks([
      "<h2>Findings</h2>",
      "<p>Evidence appears before the figure.</p>",
      '<figure><img src="/images/shared/brand/gnsrl-primary-logo.png" alt="GNSRL figure"><figcaption>Figure 1. GNSRL model.</figcaption></figure>',
      "<table><thead><tr><th>Measure</th><th>Result</th></tr></thead><tbody><tr><td>Trust</td><td>Improved</td></tr></tbody></table>",
    ].join(""));

    expect(blocks.map((block) => block.type)).toEqual([
      "heading", "paragraph", "image", "caption", "table",
    ]);
    expect(blocks.at(-1)).toMatchObject({
      rows: [
        [{ text: "Measure", heading: true }, { text: "Result", heading: true }],
        [{ text: "Trust", heading: false }, { text: "Improved", heading: false }],
      ],
    });
  });

  test("creates a self-contained branded PDF with no Word download reference", async () => {
    const pdf = await createManagedContentPdf({
      kind: "publication",
      slug: "responsible-research",
      header: "Responsible Research",
      description: "<p>A standardized GNSRL abstract.</p>",
      content: '<h2>Results</h2><p>Complete content.</p><table><tr><th>Item</th><th>Value</th></tr><tr><td>One</td><td>Two</td></tr></table><figure><img src="/images/shared/brand/gnsrl-primary-logo.png" alt="Figure"><figcaption>Figure 1</figcaption></figure>',
      publication_authors: [{ name: "Dr Example", affiliation: "GNSRL" }],
      references_html: "<p>Example, A. (2026). Research.</p>",
      document_url: "/uploads/private-source.docx",
    }, "http://localhost:3001");
    const encoded = pdf.toString("hex");
    const raw = pdf.toString("latin1");

    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(raw.match(/\/Subtype \/Image/g)?.length).toBeGreaterThanOrEqual(2);
    expect(raw).toContain("/ToUnicode");
    expect(raw).toMatch(/\/BaseFont \/[A-Z]+\+Manrope/);
    expect(raw).toContain("/Count 1");
    expect(encoded).not.toContain(Buffer.from("private-source.docx").toString("hex"));
  });

  test("repeats the GNSRL page frame throughout a long document", async () => {
    const sections = Array.from({ length: 18 }, (_, index) => `
      <h2>Research section ${index + 1}</h2>
      <p>Uploaded source typography and spacing are normalized while the approved heading, paragraph, figure and table order remains intact in the GNSRL reading format.</p>
    `).join("");
    const pdf = await createManagedContentPdf({
      kind: "publication",
      slug: "long-form-qa",
      header: "Responsible Research and Public Value",
      description: "<p>A multi-page visual quality sample.</p>",
      image_url: "/images/shared/brand/gnsrl-primary-logo.png",
      publication_authors: [
        { name: "Dr Example Researcher", affiliation: "GNSRL" },
        { name: "Prof External Author", affiliation: "Example University" },
      ],
      content: `<table><tr><th>Requirement</th><th>Result</th></tr><tr><td>Images retained</td><td>Verified</td></tr><tr><td>Tables retained</td><td>Verified</td></tr></table><figure><img src="/images/shared/brand/gnsrl-primary-logo.png" alt="GNSRL"><figcaption>Figure 1. GNSRL identity.</figcaption></figure>${sections}`,
      references_html: "<p>GNSRL. (2026). Responsible Research and Public Value.</p>",
    }, "http://localhost:3001");
    const raw = pdf.toString("latin1");
    const pageCount = Number(raw.match(/\/Type \/Pages[\s\S]*?\/Count (\d+)/)?.[1] ?? 0);

    expect(pageCount).toBeGreaterThanOrEqual(3);
    expect(raw.match(/54 796\.89 m/g)).toHaveLength(pageCount);
    expect(raw.match(/\/I\d+ Do/g)?.length).toBeGreaterThanOrEqual(pageCount + 1);
    if (process.env.GNSRL_PDF_QA_OUTPUT) {
      await mkdir(dirname(process.env.GNSRL_PDF_QA_OUTPUT), { recursive: true });
      await writeFile(process.env.GNSRL_PDF_QA_OUTPUT, pdf);
    }
  });
});
