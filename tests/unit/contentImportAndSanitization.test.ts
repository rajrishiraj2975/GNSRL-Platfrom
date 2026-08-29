import { describe, expect, test } from "vitest";

import {
  extractScholarlySections,
  groupImportedFigures,
} from "../../backend/vercel/docxScholarlyExtraction";
import { extractManagedDocument } from "../../backend/vercel/docxManagedContentExtraction";
import { contentValues } from "../../backend/vercel/adminContentRouteSupport";
import { managedPlainText, managedQaHtml, managedRichHtml } from "../../app/data/richText";

describe("managed content sanitization", () => {
  test("removes scripts, event handlers and unsafe links", () => {
    const source = '<script>alert("x")</script><p onclick="steal()">Hello <strong>world</strong></p><a href="javascript:steal()">Unsafe</a>';

    expect(managedRichHtml(source)).toBe(
      "<p>Hello <strong>world</strong></p><a>Unsafe</a>",
    );
  });

  test("retains safe application links with defensive browser attributes", () => {
    expect(managedRichHtml('<a href="/library/item">Read</a>')).toBe(
      '<a href="/library/item" target="_blank" rel="noopener noreferrer">Read</a>',
    );
    expect(managedRichHtml('<a href="https://example.org/research">Source</a>')).toBe(
      '<a href="https://example.org/research" target="_blank" rel="noopener noreferrer">Source</a>',
    );
  });

  test("normalizes numbered headings by hierarchy depth", () => {
    expect(managedRichHtml("<h5>1 Introduction</h5><h2>1.2 Scope</h2><h1>1.2.3 Detail</h1>"))
      .toBe("<h2>1 Introduction</h2><h3>1.2 Scope</h3><h4>1.2.3 Detail</h4>");
  });

  test("creates a clean single-line plain-text summary", () => {
    expect(managedPlainText("<p>Hello <strong>research</strong></p><p>Next<br>line</p>"))
      .toBe("Hello research Next line");
  });

  test("removes every source-document typography and colour override", () => {
    const source = '<p style="font-family: Arial; font-size: 64px; color: red">Outside</p><span onclick="bad()" style="font-family: Manrope; font-size: 24px; color: #c76800; background: #fff3df">Approved</span>';

    expect(managedRichHtml(source)).toBe(
      "<p>Outside</p><span>Approved</span>",
    );
  });

  test("locks Q&A imports to questions, subheadings and standard body copy", () => {
    const source = '<h1 style="font-family: Arial; font-size: 36px; color: #c76800">Question?</h1><p style="font-family: Manrope; font-size: 24px; color: #1268f3">Answer.</p><h5>Subheading</h5>';

    expect(managedQaHtml(source)).toBe(
      "<h2>Question?</h2><p>Answer.</p><h3>Subheading</h3>",
    );
  });

  test("turns pasted Word interview markup into separate question and answer blocks", () => {
    const source = '<div class="WordSection1"><h1 style="font-family: Arial">1. What shaped your work?<p class="MsoNormal">Public speaking and learning shaped it.</p><h1>2. What should readers remember?</h1><p>Confidence is a skill that can be practised.</p></h1></div>';

    expect(managedQaHtml(source)).toBe(
      "<h2>What shaped your work?</h2><p>Public speaking and learning shaped it.</p><h2>What should readers remember?</h2><p>Confidence is a skill that can be practised.</p>",
    );
  });

  test("drops unsafe CSS values while retaining safe alignment", () => {
    expect(managedRichHtml('<p style="text-align: center; background-image:url(javascript:bad); color: expression(bad)">Aligned</p>'))
      .toBe('<p style="text-align:center">Aligned</p>');
  });
});

describe("DOCX managed-content extraction", () => {
  test("prepares Program and standard Insight documents without losing figures, tables or links", () => {
    const source = [
      '<h1 style="font-family:Calibri;color:red">Responsible Innovation</h1>',
      '<p style="font-size:22px">A short introduction with <a href="https://example.org/report">the original report</a>.</p>',
      '<figure><img src="/uploads/figure.png" alt="Figure 1"><figcaption>Figure 1</figcaption></figure>',
      '<table><tbody><tr><th>Measure</th><td>Result</td></tr></tbody></table>',
    ].join("");

    const result = extractManagedDocument(source, "standard");

    expect(result.title).toBe("Responsible Innovation");
    expect(result.summaryHtml).toContain("A short introduction");
    expect(result.contentHtml).not.toContain("font-family");
    expect(result.contentHtml).not.toContain("font-size");
    expect(result.contentHtml).not.toContain("color:");
    expect(result.contentHtml).toContain('href="https://example.org/report" target="_blank" rel="noopener noreferrer"');
    expect(result.contentHtml).toContain('<img src="/uploads/figure.png" alt="Figure 1">');
    expect(result.tableCount).toBe(1);
    expect(result.linkCount).toBe(1);
  });

  test("uses the Innocent hierarchy for every imported written Q&A", () => {
    const source = '<h1>Public Speaking Beyond AI</h1><h2 style="font:32px Arial;color:brown">What shaped your confidence?</h2><p style="font-size:20px;color:blue">Practice and feedback shaped it.</p><h3>Supporting context</h3>';
    const result = extractManagedDocument(source, "qa");

    expect(result.title).toBe("Public Speaking Beyond AI");
    expect(result.contentHtml).toBe("<h2>What shaped your confidence?</h2><p>Practice and feedback shaped it.</p><h3>Supporting context</h3>");
  });
});

describe("managed-content save boundary", () => {
  test("normalises pasted Program, Library and Q&A content again before database storage", () => {
    const program = contentValues({
      kind: "program",
      header: "Human-centred systems",
      domains: ["AI + Biosensing"],
      content: '<h2 style="font:60px Arial;color:red">Program section</h2><p>Body</p>',
      document_url: "/uploads/program.docx",
    });
    const publication = contentValues({
      kind: "publication",
      header: "Responsible research",
      category_id: 1,
      publication_mode: "hosted",
      document_url: "/uploads/library.docx",
      publication_authors: [
        { id: "member-11", source: "member", member_id: 11, name: "Dr One", affiliation: "GNSRL" },
        { id: "external-1", source: "external", member_id: null, name: "Dr Two", affiliation: "Example University" },
      ],
      content: '<table style="font-family:Calibri"><tbody><tr><td style="color:red">Evidence</td></tr></tbody></table>',
    });
    const interview = contentValues({
      kind: "insight",
      header: "A research conversation",
      content_type: "interview",
      interview_format: "q-and-a",
      interviewer_name: "GNSRL Editorial Team",
      content: '<h1 style="font-size:42px;color:brown">What matters?</h1><p style="font-family:Calibri">Trust.</p>',
      document_url: "/uploads/interview.docx",
    });

    expect(program.content).toBe("<h2>Program section</h2><p>Body</p>");
    expect(program.documentUrl).toBe("/uploads/program.docx");
    expect(publication.content).toBe("<table><tbody><tr><td>Evidence</td></tr></tbody></table>");
    expect(publication.documentUrl).toBe("/uploads/library.docx");
    expect(publication.authors).toEqual([
      { id: "member-11", source: "member", member_id: 11, name: "Dr One", affiliation: "GNSRL" },
      { id: "external-1", source: "external", member_id: null, name: "Dr Two", affiliation: "Example University" },
    ]);
    expect(publication.authorName).toBe("Dr One; Dr Two");
    expect(publication.affiliations).toBe("Dr One: GNSRL\nDr Two: Example University");
    expect(publication.referencesHtml).toBe("");
    expect(interview.content).toBe("<h2>What matters?</h2><p>Trust.</p>");
    expect(interview.documentUrl).toBe("/uploads/interview.docx");
  });

  test("requires an affiliation for every Library author and rejects a duplicate member", () => {
    const base = {
      kind: "publication",
      header: "Author validation",
      category_id: 1,
      publication_mode: "hosted",
      document_url: "/uploads/library.docx",
      content: "<p>Body</p>",
    };
    expect(() => contentValues({
      ...base,
      publication_authors: [{ id: "one", source: "external", name: "Dr One", affiliation: "" }],
    })).toThrow("Author 1 affiliation");
    expect(() => contentValues({
      ...base,
      publication_authors: [
        { id: "one", source: "member", member_id: 7, name: "Dr One", affiliation: "GNSRL" },
        { id: "two", source: "member", member_id: 7, name: "Dr One", affiliation: "GNSRL" },
      ],
    })).toThrow("same GNSRL member");
  });
});

describe("DOCX scholarly content extraction", () => {
  test("separates title, authors, abstract, keywords, body and references", () => {
    const source = [
      "<h1>Responsible Neurotechnology</h1>",
      "<p>Dr One; Dr Two</p>",
      "<h2>Abstract</h2>",
      "<p>This study examines public value.</p>",
      "<p><strong>Keywords:</strong> neuro rights; governance, trust</p>",
      "<h2>1 Introduction</h2>",
      "<p>The main body begins here.</p>",
      "<h2>References</h2>",
      "<p>One, A. (2026). Example.</p>",
    ].join("");

    const result = extractScholarlySections(source);

    expect(result.title).toBe("Responsible Neurotechnology");
    expect(result.authors).toBe("Dr One; Dr Two");
    expect(result.abstractHtml).toContain("This study examines public value.");
    expect(result.keywords).toEqual(["neuro rights", "governance", "trust"]);
    expect(result.contentHtml).toContain("<h2>1 Introduction</h2>");
    expect(result.contentHtml).toContain("The main body begins here.");
    expect(result.contentHtml).not.toContain("Keywords:");
    expect(result.referencesHtml).toContain("One, A. (2026). Example.");
  });

  test("groups a converted image and caption into one figure", () => {
    expect(groupImportedFigures('<img src="/uploads/figure-1.png"><figcaption>Figure 1</figcaption>'))
      .toBe('<figure><img src="/uploads/figure-1.png"><figcaption>Figure 1</figcaption></figure>');
  });

  test("leaves every absent scholarly section empty instead of generating content", () => {
    const result = extractScholarlySections("<h1>A record without references</h1><p>Dr One</p><h2>Methods</h2><p>Method text.</p>");

    expect(result.abstractHtml).toBe("");
    expect(result.keywords).toEqual([]);
    expect(result.referencesHtml).toBe("");
  });
});
