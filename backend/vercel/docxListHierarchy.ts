import JSZip from "jszip";

const valueOf = (xml: string, tag: string) =>
  xml.match(new RegExp(`<w:${tag}\\b[^>]*w:val=["'](\\d+)["']`, "i"))?.[1];

const numberingBaseIndents = (xml: string) => {
  const abstractIndents = new Map<string, number>();
  const abstractPattern = /<w:abstractNum\b[^>]*w:abstractNumId=["'](\d+)["'][^>]*>([\s\S]*?)<\/w:abstractNum>/gi;
  for (const match of xml.matchAll(abstractPattern)) {
    const levelZero = match[2].match(/<w:lvl\b[^>]*w:ilvl=["']0["'][^>]*>([\s\S]*?)<\/w:lvl>/i)?.[1] ?? "";
    const left = Number(levelZero.match(/<w:ind\b[^>]*w:left=["'](\d+)["']/i)?.[1] ?? 0);
    abstractIndents.set(match[1], left);
  }
  const numIndents = new Map<string, number>();
  const numPattern = /<w:num\b[^>]*w:numId=["'](\d+)["'][^>]*>([\s\S]*?)<\/w:num>/gi;
  for (const match of xml.matchAll(numPattern)) {
    const abstractId = valueOf(match[2], "abstractNumId");
    if (abstractId) numIndents.set(match[1], abstractIndents.get(abstractId) ?? 0);
  }
  return numIndents;
};

const restoreParagraphLevels = (documentXml: string, baseIndents: Map<string, number>) => {
  const deeperIndents = new Map<string, number[]>();
  for (const match of documentXml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/gi)) {
    const properties = match[1].match(/<w:pPr\b[^>]*>([\s\S]*?)<\/w:pPr>/i)?.[1] ?? "";
    const numId = valueOf(properties, "numId");
    const left = Number(properties.match(/<w:ind\b[^>]*w:left=["'](\d+)["']/i)?.[1] ?? 0);
    if (!numId || numId === "0" || left <= (baseIndents.get(numId) ?? 0)) continue;
    const values = deeperIndents.get(numId) ?? [];
    if (!values.includes(left)) values.push(left);
    deeperIndents.set(numId, values);
  }
  for (const values of deeperIndents.values()) values.sort((a, b) => a - b);

  return documentXml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/gi, (paragraph) => {
    const properties = paragraph.match(/<w:pPr\b[^>]*>([\s\S]*?)<\/w:pPr>/i)?.[1] ?? "";
    const numId = valueOf(properties, "numId");
    const currentLevel = Number(valueOf(properties, "ilvl") ?? 0);
    const left = Number(properties.match(/<w:ind\b[^>]*w:left=["'](\d+)["']/i)?.[1] ?? 0);
    const levels = numId ? deeperIndents.get(numId) ?? [] : [];
    if (!numId || currentLevel > 0 || !left || !levels.includes(left)) return paragraph;
    const inferredLevel = levels.indexOf(left) + 1;
    return paragraph.replace(/(<w:ilvl\b[^>]*w:val=["'])\d+(["'][^>]*>)/i, `$1${inferredLevel}$2`);
  });
};

/** Restores nesting in Word files that encode sub-list depth as paragraph indentation. */
export const normalizeDocxListHierarchy = async (buffer: Buffer) => {
  const zip = await JSZip.loadAsync(buffer);
  const documentFile = zip.file("word/document.xml");
  const numberingFile = zip.file("word/numbering.xml");
  if (!documentFile || !numberingFile) return buffer;
  const [documentXml, numberingXml] = await Promise.all([documentFile.async("string"), numberingFile.async("string")]);
  const normalized = restoreParagraphLevels(documentXml, numberingBaseIndents(numberingXml));
  if (normalized === documentXml) return buffer;
  zip.file("word/document.xml", normalized);
  return Buffer.from(await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" }));
};
