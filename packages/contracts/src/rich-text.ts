const allowedTags = new Set([
  "p", "div", "span", "br", "strong", "b", "em", "i", "u", "s", "strike",
  "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote",
  "hr", "sup", "sub", "figure", "figcaption", "img", "a", "table", "thead",
  "tbody", "tfoot", "tr", "th", "td", "caption", "colgroup", "col",
]);

const voidTags = new Set(["br", "hr", "img", "col"]);
const safeUrl = (value: string) => /^(https?:\/\/|#|\/(?!\/))/i.test(value)
  ? value.replace(/"/g, "&quot;")
  : "";

const attributeValue = (attributes: string, name: string) =>
  attributes.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1] ?? "";

const normaliseCssValue = (value: string) => value.toLowerCase().replace(/\s+/g, "").trim();

const safeInlineStyle = (attributes: string) => {
  const source = attributeValue(attributes, "style");
  const declarations: string[] = [];
  for (const declaration of source.split(";")) {
    const separator = declaration.indexOf(":");
    if (separator < 1) continue;
    const property = declaration.slice(0, separator).trim().toLowerCase();
    const rawValue = declaration.slice(separator + 1).trim();
    const value = normaliseCssValue(rawValue);
    if (/[{}]|url\(|expression\(|javascript:/i.test(rawValue)) continue;
    if (property === "text-align" && /^(left|right|center|justify)$/.test(value)) declarations.push(`text-align:${value}`);
  }
  return declarations.length ? ` style="${[...new Set(declarations)].join(";")}"` : "";
};

const normalizeNumberedHeadingHierarchy = (html: string) => html.replace(
  /<(h[1-6])>([\s\S]*?)<\/\1>/gi,
  (_match, _sourceTag: string, content: string) => {
    const visibleText = content.replace(/<[^>]+>/g, "").replace(/&nbsp;/gi, " ").trim();
    const sectionNumber = visibleText.match(/^(\d+(?:\.\d+)*)\s+/)?.[1];
    if (!sectionNumber) return _match;
    const targetLevel = Math.min(6, sectionNumber.split(".").length + 1);
    return `<h${targetLevel}>${content}</h${targetLevel}>`;
  },
);

export const managedRichHtml = (value: string) => normalizeNumberedHeadingHierarchy(value
  .replace(/<(script|style|iframe|object|embed|svg|xml)\b[\s\S]*?<\/\1>/gi, "")
  .replace(/<\/?font\b[^>]*>/gi, (match) => match.startsWith("</") ? "</span>" : "<span>")
  .replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (match, tagName: string, attributes: string) => {
    const tag = tagName.toLowerCase();
    if (!allowedTags.has(tag)) return "";
    if (match.startsWith("</")) return voidTags.has(tag) ? "" : `</${tag}>`;
    if (tag === "br" || tag === "hr") return `<${tag}>`;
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
      return `<${tag}${spans}${safeInlineStyle(attributes)}>`;
    }
    if (tag === "p" && /\bMsoListParagraph/i.test(attributeValue(attributes, "class"))) {
      return `<p class="managedListParagraph"${safeInlineStyle(attributes)}>`;
    }
    return `<${tag}${safeInlineStyle(attributes)}>`;
  })
  .replace(/\r?\n/g, "<br>"));

const decodeEntities = (value: string) => value
  .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
  .replace(/&#(?:0*39|x0*27);/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
  .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
  .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) => String.fromCodePoint(Number.parseInt(code, 16)));

const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const officeTextBlocks = (value: string) => decodeEntities(value
  .replace(/<br\s*\/?\s*>/gi, "\n")
  .replace(/<\/(?:p|div|h[1-6]|li|blockquote|tr)>/gi, "\n")
  .replace(/<(?:p|div|h[1-6]|li|blockquote|tr)\b[^>]*>/gi, "\n")
  .replace(/<[^>]+>/g, ""))
  .split(/\n+/)
  .map((block) => block.replace(/\s+/g, " ").trim())
  .filter(Boolean);

const standardizeQaStructure = (value: string) => value
  .replace(/\sstyle="[^"]*"/gi, "")
  .replace(/<(\/?)h1>/gi, "<$1h2>")
  .replace(/<(\/?)h[4-6]>/gi, "<$1h3>");

export const managedQaHtml = (value: string) => {
  const cleaned = managedRichHtml(value);
  const hasWordMarkup = /(Mso|WordSection|<o:p|mso-|font-family\s*:\s*(?:Arial|Times|Calibri|Montserrat|Montesserat))/i.test(value);
  if (!hasWordMarkup) return standardizeQaStructure(cleaned);
  const sections: Array<{ question: string; answers: string[] }> = [];
  for (const block of officeTextBlocks(value)) {
    const question = block.match(/^\d+[.)]\s*(.+)$/);
    if (question) sections.push({ question: question[1].trim(), answers: [] });
    else if (sections.length) sections.at(-1)?.answers.push(block);
  }
  if (sections.length < 2) return standardizeQaStructure(cleaned);
  return sections.map(({ question, answers }) => [
    `<h2>${escapeHtml(question)}</h2>`,
    ...answers.map((answer) => `<p>${escapeHtml(answer)}</p>`),
  ].join("")).join("");
};

export const managedPlainText = (value: string) => decodeEntities(value
  .replace(/<br\s*\/?\s*>/gi, " ")
  .replace(/<\/(?:p|h[1-6]|div|li|blockquote)>/gi, " ")
  .replace(/<[^>]+>/g, ""))
  .replace(/\s+/g, " ")
  .trim();
