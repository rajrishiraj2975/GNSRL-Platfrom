import { managedPlainText, managedQaHtml, managedRichHtml } from "@gnsrl/contracts";

export type ManagedDocumentMode = "standard" | "qa";

const firstMatch = (html: string, pattern: RegExp) => html.match(pattern)?.[0] ?? "";

/** Convert Mammoth HTML into the shared fields used by Programs and Insights. */
export const extractManagedDocument = (html: string, mode: ManagedDocumentMode) => {
  const titleElement = firstMatch(html, /<h1\b[^>]*>[\s\S]*?<\/h1>/i);
  const title = managedPlainText(titleElement);
  const bodySource = titleElement ? html.replace(titleElement, "") : html;
  const contentHtml = mode === "qa" ? managedQaHtml(bodySource) : managedRichHtml(bodySource);
  const firstParagraph = firstMatch(contentHtml, /<p\b[^>]*>[\s\S]*?<\/p>/i);
  const summaryHtml = firstParagraph ? managedRichHtml(firstParagraph) : "";
  return {
    title,
    summaryHtml,
    contentHtml,
    tableCount: (contentHtml.match(/<table\b/gi) ?? []).length,
    linkCount: (contentHtml.match(/<a\b/gi) ?? []).length,
  };
};
