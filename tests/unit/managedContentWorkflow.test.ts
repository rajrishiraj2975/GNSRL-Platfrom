import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("managed Program, Library and Insight workflow", () => {
  test("all three Admin managers expose the same controlled DOCX intake", () => {
    const programAndLibrary = source("../../app/admin/components/ContentManagerPanel.tsx");
    const library = source("../../app/admin/components/ScholarlyPublicationFields.tsx");
    const insights = source("../../app/admin/components/InsightsManagerPanel.tsx");
    const intake = source("../../app/admin/components/ManagedContentImportPanel.tsx");
    const api = source("../../app/admin/api.ts");

    expect(programAndLibrary).toContain("<ManagedContentImportPanel");
    expect(programAndLibrary).toContain("uploadAdminDocument(document, kind, token)");
    expect(library).toContain("<ManagedContentImportPanel");
    expect(insights).toContain("uploadAdminDocument(document, \"insight\", token, mode)");
    expect(insights).toContain("<ManagedContentImportPanel");
    expect(intake).toContain("Text only");
    expect(intake).toContain("Images or tables");
    expect(intake).toContain("DOCX only, maximum 20 MB");
    expect(api).toContain('formData.append("kind", kind)');
    expect(api).toContain('formData.append("mode", mode)');
  });

  test("the backend authorises each document against its own module permission", () => {
    const route = source("../../backend/vercel/adminContentUploadRoutes.ts");
    expect(route).toContain('program: "content.program.create_edit"');
    expect(route).toContain('publication: "content.library.create_edit"');
    expect(route).toContain('insight: "content.insight.create_edit"');
    expect(route).toContain('folder = kind === "publication" ? "research-library" : kind === "program" ? "programs" : "insights"');
  });

  test("the Admin editor cannot override locked fonts, sizes or colours", () => {
    const editor = source("../../app/admin/components/AdminRichTextEditor.tsx");
    expect(editor).not.toContain('aria-label="Font family"');
    expect(editor).not.toContain('aria-label="Font size"');
    expect(editor).not.toContain("foreColor");
    expect(editor).not.toContain("hiliteColor");
    expect(editor).toContain('title="Paste as text"');
    expect(editor).toContain('title="Add link"');
    expect(editor).toContain("fonts, sizes and colours remain locked");
  });

  test("every public detail renderer uses the managed sanitiser and responsive content class", () => {
    const programs = source("../../app/components/ManagedContentDetailPage.tsx");
    const library = source("../../app/components/PublicationDetailPage.tsx");
    const insights = source("../../app/components/InsightDetailPage.tsx");
    const styles = source("../../app/styles/managed-content.css");

    for (const component of [programs, library, insights]) {
      expect(component).toContain("managedRichHtml");
      expect(component).toContain("managedRichText");
    }
    expect(insights).toContain("managedQaHtml");
    expect(styles).toContain("font: 400 var(--gnsrl-body-size)/1.65");
    expect(styles).toContain("font: 600 var(--gnsrl-content-heading-size)/1.3");
    expect(styles).toMatch(/\.managedRichText img \{[^}]*max-width: 100%[^}]*height: auto/);
    expect(styles).toMatch(/\.managedRichText table \{[^}]*overflow-x: auto/);
  });
});
