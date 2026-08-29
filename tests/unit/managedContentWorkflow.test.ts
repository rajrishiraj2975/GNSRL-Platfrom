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

  test("Library Add supports ordered member and external authors with one affiliation per author", () => {
    const library = source("../../app/admin/components/ScholarlyPublicationFields.tsx");
    const authors = source("../../app/admin/components/PublicationAuthorsEditor.tsx");
    const api = source("../../app/admin/api.ts");

    expect(library).toContain("<PublicationAuthorsEditor");
    expect(authors).toContain("Find a GNSRL member");
    expect(authors).toContain("Add External Author");
    expect(authors).toContain("Every author requires an affiliation");
    expect(authors).toContain("Move ${author.name");
    expect(api).toContain("/admin/library-author-members?");
  });

  test("Library extraction and public details never invent missing sections or optional metadata", () => {
    const manager = source("../../app/admin/components/ContentManagerPanel.tsx");
    const fields = source("../../app/admin/components/ScholarlyPublicationFields.tsx");
    const publicPage = source("../../app/components/PublicationDetailPage.tsx");

    expect(manager).toContain('references_html: uploaded.references_html || ""');
    expect(manager).toContain('description: uploaded.abstract_html || ""');
    expect(fields).toContain("Missing sections remain empty");
    expect(fields).toContain('__html: draft.references_html || ""');
    expect(fields).not.toContain("Upload a DOCX to extract references");
    expect(publicPage).toContain("record?.publication_authors?.length");
    expect(publicPage).toContain("author.affiliation ?");
    expect(publicPage).toContain("hasReferences ?");
    expect(publicPage).toContain("declarations.length ?");
    expect(publicPage).not.toContain("GNSRL research and governance framework");
    expect(publicPage).not.toContain("Funding information is reported by the authors");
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
