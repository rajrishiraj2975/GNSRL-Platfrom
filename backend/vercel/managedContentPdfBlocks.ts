import { managedPlainText, managedRichHtml } from "@gnsrl/contracts";

export type PdfTableCell = { text: string; heading: boolean };
export type PdfContentBlock =
  | { type: "heading"; level: number; text: string }
  | { type: "paragraph" | "quote" | "caption"; text: string }
  | { type: "list"; text: string }
  | { type: "image"; src: string; alt: string }
  | { type: "table"; rows: PdfTableCell[][] }
  | { type: "rule" };

const attribute = (markup: string, name: string) => markup
  .match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1] ?? "";

const imageBlocks = (markup: string): PdfContentBlock[] => Array.from(
  markup.matchAll(/<img\b[^>]*>/gi),
).map((match) => ({
  type: "image" as const,
  src: attribute(match[0], "src"),
  alt: attribute(match[0], "alt") || "Content image",
})).filter((item) => item.src);

const tableBlock = (markup: string): PdfContentBlock | undefined => {
  const rows = Array.from(markup.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)).map((row) => (
    Array.from(row[1].matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi)).map((cell) => ({
      text: managedPlainText(cell[2]),
      heading: cell[1].toLowerCase() === "th",
    }))
  )).filter((row) => row.length);
  return rows.length ? { type: "table", rows } : undefined;
};

/** Convert approved managed HTML into a deterministic sequence for PDF rendering. */
export const managedPdfBlocks = (source: string): PdfContentBlock[] => {
  if (!source.trim()) return [];
  const html = managedRichHtml(source);
  if (!/<[a-z][\s\S]*>/i.test(html)) return [{ type: "paragraph", text: managedPlainText(html) }];
  const blocks: PdfContentBlock[] = [];
  const pattern = /<table\b[^>]*>[\s\S]*?<\/table>|<(h[1-6]|p|li|blockquote|figcaption|div)\b[^>]*>([\s\S]*?)<\/\1>|<img\b[^>]*>|<hr\b[^>]*>/gi;
  for (const match of html.matchAll(pattern)) {
    const markup = match[0];
    if (/^<table/i.test(markup)) {
      const table = tableBlock(markup);
      if (table) blocks.push(table);
      blocks.push(...imageBlocks(markup));
      continue;
    }
    if (/^<img/i.test(markup)) {
      blocks.push(...imageBlocks(markup));
      continue;
    }
    if (/^<hr/i.test(markup)) {
      blocks.push({ type: "rule" });
      continue;
    }
    const tag = (match[1] || "").toLowerCase();
    const inner = match[2] || "";
    blocks.push(...imageBlocks(inner));
    const text = managedPlainText(inner.replace(/<img\b[^>]*>/gi, ""));
    if (!text) continue;
    if (/^h[1-6]$/.test(tag)) blocks.push({ type: "heading", level: Number(tag[1]), text });
    else if (tag === "li") blocks.push({ type: "list", text });
    else if (tag === "blockquote") blocks.push({ type: "quote", text });
    else if (tag === "figcaption") blocks.push({ type: "caption", text });
    else blocks.push({ type: "paragraph", text });
  }
  if (!blocks.length) {
    const text = managedPlainText(html);
    if (text) blocks.push({ type: "paragraph", text });
  }
  return blocks;
};
