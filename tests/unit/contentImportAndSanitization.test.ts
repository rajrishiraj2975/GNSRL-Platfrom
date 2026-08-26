import { describe, expect, test } from "vitest";

import {
  extractScholarlySections,
  groupImportedFigures,
} from "../../backend/vercel/docxScholarlyExtraction";
import { managedPlainText, managedRichHtml } from "../../app/data/richText";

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
});
