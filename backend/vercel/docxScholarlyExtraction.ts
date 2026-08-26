type ScholarlySections = {
  title: string;
  authors: string;
  abstractHtml: string;
  keywords: string[];
  contentHtml: string;
  referencesHtml: string;
};

const decodeText = (value: string) => value
  .replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/gi, " ")
  .replace(/&amp;/gi, "&")
  .replace(/&lt;/gi, "<")
  .replace(/&gt;/gi, ">")
  .replace(/&quot;/gi, '"')
  .replace(/&#39;/gi, "'")
  .replace(/\s+/g, " ")
  .trim();

const headingPattern = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;

const headingLocations = (html: string) => Array.from(html.matchAll(headingPattern)).map((match) => ({
  index: match.index ?? 0,
  end: (match.index ?? 0) + match[0].length,
  level: Number(match[1]),
  text: decodeText(match[2]),
}));

const sectionAfter = (html: string, headings: ReturnType<typeof headingLocations>, index: number) => {
  const heading = headings[index];
  if (!heading) return "";
  const end = headings.slice(index + 1).find((candidate) => candidate.level <= heading.level)?.index ?? html.length;
  return html.slice(heading.end, end).trim();
};

const paragraphTexts = (html: string) => Array.from(html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi))
  .map((match) => decodeText(match[1].replace(/<sup\b[^>]*>[\s\S]*?<\/sup>/gi, "")))
  .filter(Boolean);

const keywordValues = (html: string) => {
  const text = decodeText(html).replace(/^keywords?\s*[:\-]?\s*/i, "");
  return text.split(/[;,]/).map((value) => value.trim()).filter(Boolean).slice(0, 20);
};

const removeKeywordParagraph = (html: string) => html.replace(
  /<p\b[^>]*>\s*(?:<strong>)?\s*keywords?\s*:\s*(?:<\/strong>)?[\s\S]*?<\/p>/i,
  "",
);

/** Split one converted Word manuscript into the fields used by the Library record. */
export const extractScholarlySections = (html: string): ScholarlySections => {
  const headings = headingLocations(html);
  const titleHeading = headings.find((heading) => heading.level === 1) ?? headings[0];
  const title = titleHeading?.text ?? paragraphTexts(html)[0] ?? "";
  const abstractIndex = headings.findIndex((heading) => /^abstract\b/i.test(heading.text));
  const referenceIndex = headings.findIndex((heading) => /^(references|bibliography|works cited)\b/i.test(heading.text));
  const keywordIndex = headings.findIndex((heading) => /^keywords?\b/i.test(heading.text));

  const abstractHtml = abstractIndex >= 0 ? sectionAfter(html, headings, abstractIndex) : "";
  const keywordHeadingHtml = keywordIndex >= 0 ? sectionAfter(html, headings, keywordIndex) : "";
  const inlineKeyword = html.match(/<p\b[^>]*>\s*(?:<strong>)?\s*keywords?\s*:\s*(?:<\/strong>)?([\s\S]*?)<\/p>/i)?.[1] ?? "";
  const keywords = keywordValues(keywordHeadingHtml || inlineKeyword);

  const preambleStart = titleHeading?.end ?? 0;
  const preambleEnd = abstractIndex >= 0 ? headings[abstractIndex].index : (headings.find((heading) => heading.index > preambleStart)?.index ?? html.length);
  const authors = paragraphTexts(html.slice(preambleStart, preambleEnd))[0] ?? "";

  const contentStart = (() => {
    if (keywordIndex >= 0) {
      const heading = headings[keywordIndex];
      return headings.find((candidate) => candidate.index > heading.index && candidate.level <= heading.level)?.index ?? heading.end;
    }
    if (abstractIndex >= 0) {
      const abstractHeading = headings[abstractIndex];
      return headings.find((candidate) => candidate.index > abstractHeading.index && candidate.level <= abstractHeading.level)?.index ?? abstractHeading.end;
    }
    return titleHeading?.end ?? 0;
  })();
  const contentEnd = referenceIndex >= 0 ? headings[referenceIndex].index : html.length;
  const contentHtml = removeKeywordParagraph(html.slice(contentStart, contentEnd)).trim();
  const referencesHtml = referenceIndex >= 0 ? sectionAfter(html, headings, referenceIndex) : "";

  return { title, authors, abstractHtml, keywords, contentHtml, referencesHtml };
};

/** Keep each imported figure and its caption together without changing document order. */
export const groupImportedFigures = (html: string) => html
  .replace(/<p\b[^>]*>\s*(<img\b[^>]*>)\s*<\/p>\s*<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/gi, "<figure>$1<figcaption>$2</figcaption></figure>")
  .replace(/(<img\b[^>]*>)\s*<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/gi, "<figure>$1<figcaption>$2</figcaption></figure>")
  .replace(/<p\b[^>]*>\s*(<img\b[^>]*>)\s*<\/p>/gi, "<figure>$1</figure>")
  .replace(/(?<!<figure>)(<img\b[^>]*>)(?!\s*<\/figure>)/gi, "<figure>$1</figure>");
