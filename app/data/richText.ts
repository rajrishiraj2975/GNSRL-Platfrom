const allowedTags = new Set([
  "p", "div", "br", "strong", "b", "em", "i", "u", "ul", "ol", "li",
  "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "hr", "sup", "sub",
  "figure", "figcaption", "img", "a", "table", "thead", "tbody", "tfoot", "tr",
  "th", "td", "caption", "colgroup", "col",
]);

// Production Library assets use HTTPS (Vercel Blob), while local verification
// uses files retained beneath /uploads. Both are trusted application URLs.
const safeUrl = (value: string) => /^(https?:\/\/|#|\/(?!\/))/i.test(value) ? value.replace(/"/g, "&quot;") : "";

const attributeValue = (attributes: string, name: string) =>
  attributes.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1] ?? "";

const normalizeNumberedHeadingHierarchy = (html: string) => html.replace(
  /<(h[1-6])>([\s\S]*?)<\/\1>/gi,
  (_match, _sourceTag: string, content: string) => {
    const visibleText = content.replace(/<[^>]+>/g, "").replace(/&nbsp;/gi, " ").trim();
    const sectionNumber = visibleText.match(/^(\d+(?:\.\d+)*)\s+/)?.[1];
    if (!sectionNumber) return _match;
    const depth = sectionNumber.split(".").length;
    const targetLevel = Math.min(6, depth + 1);
    return `<h${targetLevel}>${content}</h${targetLevel}>`;
  },
);

export const managedRichHtml = (value: string) => normalizeNumberedHeadingHierarchy(value.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (match, tagName: string, attributes: string) => {
  const tag = tagName.toLowerCase();
  if (!allowedTags.has(tag)) return "";
  if (match.startsWith("</") || tag === "br" || tag === "hr") return match.startsWith("</") ? `</${tag}>` : `<${tag}>`;
  if (tag === "img") {
    const src = safeUrl(attributeValue(attributes, "src"));
    if (!src) return "";
    const alt = attributeValue(attributes, "alt").replace(/["<>]/g, "");
    return `<img src="${src}" alt="${alt}">`;
  }
  if (tag === "a") {
    const href = safeUrl(attributeValue(attributes, "href"));
    return href ? `<a href="${href}" target="_blank" rel="noopener noreferrer">` : "<a>";
  }
  if (tag === "td" || tag === "th") {
    const colspan = attributeValue(attributes, "colspan");
    const rowspan = attributeValue(attributes, "rowspan");
    const spans = `${/^\d+$/.test(colspan) ? ` colspan="${colspan}"` : ""}${/^\d+$/.test(rowspan) ? ` rowspan="${rowspan}"` : ""}`;
    return `<${tag}${spans}>`;
  }
  if (tag === "p" && /\bMsoListParagraph/i.test(attributeValue(attributes, "class"))) {
    return '<p class="managedListParagraph">';
  }
  const alignment = attributes.match(/text-align\s*:\s*(left|right|center|justify)/i)?.[1]?.toLowerCase();
  return alignment ? `<${tag} style="text-align:${alignment}">` : `<${tag}>`;
}).replace(/\r?\n/g, "<br>"));

export const managedPlainText = (value: string) => value.replace(/<br\s*\/?\s*>/gi, " ").replace(/<\/p>/gi, " ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
