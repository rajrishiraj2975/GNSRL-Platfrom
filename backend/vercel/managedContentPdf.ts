import PDFDocument from "pdfkit";
import { managedPdfBlocks, type PdfContentBlock, type PdfTableCell } from "./managedContentPdfBlocks";
import { managedPdfFonts } from "./managedContentPdfFont";
import { managedPdfImage } from "./managedContentPdfImages";

type PdfAuthor = { name?: string; affiliation?: string };
type ManagedPdfEntry = Record<string, unknown> & {
  kind?: string; slug?: string; header?: string; description?: string; content?: string;
  image_url?: string; published_at?: string; author_name?: string; author_role?: string;
  publication_authors?: PdfAuthor[]; references_html?: string; keywords?: string[];
};

const colors = {
  navy: "#071731", blue: "#1268f3", orange: "#ffb24a", ink: "#172a46",
  muted: "#5f7089", line: "#d6e1ee", soft: "#f3f7fd", white: "#ffffff",
};
const labelFor = (kind: string) => kind === "publication" ? "RESEARCH LIBRARY" : kind.toUpperCase();
const text = (value: unknown) => String(value ?? "").trim();
const pageWidth = (doc: PDFKit.PDFDocument) => doc.page.width - doc.page.margins.left - doc.page.margins.right;
const pageBottom = (doc: PDFKit.PDFDocument) => doc.page.height - doc.page.margins.bottom;
const ensureSpace = (doc: PDFKit.PDFDocument, height: number) => {
  if (doc.y + height > pageBottom(doc)) doc.addPage();
};

const sectionLabel = (doc: PDFKit.PDFDocument, label: string) => {
  ensureSpace(doc, 34);
  doc.moveDown(0.55).font("Helvetica-Bold").fontSize(9).fillColor(colors.orange)
    .text(label.toUpperCase(), { characterSpacing: 1.2 });
  doc.moveDown(0.45);
};

const renderTableRow = (doc: PDFKit.PDFDocument, row: PdfTableCell[], columns: number, index: number) => {
  const width = pageWidth(doc);
  const cellWidth = width / columns;
  const fontSize = columns > 6 ? 6.5 : columns > 4 ? 7.5 : 9;
  const heights = Array.from({ length: columns }, (_, column) => {
    const cell = row[column];
    doc.font(cell?.heading ? "Helvetica-Bold" : "Helvetica").fontSize(fontSize);
    return doc.heightOfString(cell?.text || "", { width: cellWidth - 12, lineGap: 1 }) + 12;
  });
  const height = Math.max(28, ...heights);
  ensureSpace(doc, height + 2);
  const startX = doc.page.margins.left;
  const startY = doc.y;
  for (let column = 0; column < columns; column += 1) {
    const cell = row[column];
    const isHeading = Boolean(cell?.heading) || index === 0 && row.every((item) => item.heading);
    const x = startX + column * cellWidth;
    doc.save().rect(x, startY, cellWidth, height)
      .fillAndStroke(isHeading ? colors.navy : index % 2 ? colors.white : colors.soft, colors.line).restore();
    doc.font(isHeading ? "Helvetica-Bold" : "Helvetica").fontSize(fontSize)
      .fillColor(isHeading ? colors.white : colors.ink)
      .text(cell?.text || "", x + 6, startY + 6, { width: cellWidth - 12, height: height - 12, lineGap: 1 });
  }
  doc.x = doc.page.margins.left;
  doc.y = startY + height;
};

const renderBlock = async (
  doc: PDFKit.PDFDocument,
  block: PdfContentBlock,
  allowedOrigins: readonly string[],
) => {
  const width = pageWidth(doc);
  if (block.type === "heading") {
    const size = block.level <= 2 ? 17 : block.level === 3 ? 14 : 12;
    // Reserve enough room for the heading and the beginning of its following
    // paragraph so a section title is not stranded at a page boundary.
    ensureSpace(doc, block.level <= 2 ? 90 : block.level === 3 ? 75 : 62);
    doc.moveDown(0.55).font("Helvetica-Bold").fontSize(size).fillColor(colors.navy)
      .text(block.text, { width, lineGap: 2 }).moveDown(0.35);
  } else if (block.type === "paragraph" || block.type === "list") {
    const value = block.type === "list" ? `•  ${block.text}` : block.text;
    doc.font("Helvetica").fontSize(10.5).fillColor(colors.ink)
      .text(value, { width, lineGap: 3, align: block.type === "list" ? "left" : "justify" }).moveDown(0.55);
  } else if (block.type === "quote") {
    const height = doc.font("Helvetica-Oblique").fontSize(10.5)
      .heightOfString(block.text, { width: width - 28, lineGap: 3 }) + 22;
    ensureSpace(doc, height);
    const y = doc.y;
    doc.save().rect(doc.page.margins.left, y, width, height).fill(colors.soft)
      .rect(doc.page.margins.left, y, 4, height).fill(colors.orange).restore();
    doc.font("Helvetica-Oblique").fontSize(10.5).fillColor(colors.ink)
      .text(block.text, doc.page.margins.left + 16, y + 10, { width: width - 28, lineGap: 3 });
    doc.x = doc.page.margins.left;
    doc.y = y + height + 8;
  } else if (block.type === "caption") {
    doc.font("Helvetica-Oblique").fontSize(8.5).fillColor(colors.muted)
      .text(block.text, { width, align: "center", lineGap: 2 }).moveDown(0.65);
  } else if (block.type === "rule") {
    ensureSpace(doc, 20);
    doc.moveDown(0.4).strokeColor(colors.line).moveTo(doc.page.margins.left, doc.y)
      .lineTo(doc.page.width - doc.page.margins.right, doc.y).stroke().moveDown(0.7);
  } else if (block.type === "table") {
    const columns = Math.max(...block.rows.map((row) => row.length));
    block.rows.forEach((row, index) => renderTableRow(doc, row, columns, index));
    doc.moveDown(0.8);
  } else if (block.type === "image") {
    const image = await managedPdfImage(block.src, allowedOrigins);
    const maximumWidth = width;
    const maximumHeight = 310;
    const scale = Math.min(maximumWidth / image.width, maximumHeight / image.height, 1);
    const renderedWidth = image.width * scale;
    const renderedHeight = image.height * scale;
    ensureSpace(doc, renderedHeight + 14);
    const x = doc.page.margins.left + (width - renderedWidth) / 2;
    doc.image(image.buffer, x, doc.y, { width: renderedWidth, height: renderedHeight });
    doc.y += renderedHeight + 10;
    doc.x = doc.page.margins.left;
  }
};

const renderBlocks = async (
  doc: PDFKit.PDFDocument,
  html: string,
  allowedOrigins: readonly string[],
) => {
  for (const block of managedPdfBlocks(html)) await renderBlock(doc, block, allowedOrigins);
};

const renderAuthors = (doc: PDFKit.PDFDocument, entry: ManagedPdfEntry) => {
  const authors = Array.isArray(entry.publication_authors) ? entry.publication_authors : [];
  if (authors.length) {
    sectionLabel(doc, "Authors and affiliations");
    for (const author of authors) {
      ensureSpace(doc, 32);
      doc.font("Helvetica-Bold").fontSize(10.5).fillColor(colors.navy).text(text(author.name));
      if (text(author.affiliation)) doc.font("Helvetica").fontSize(9.5).fillColor(colors.muted).text(text(author.affiliation));
      doc.moveDown(0.45);
    }
  } else if (text(entry.author_name)) {
    doc.font("Helvetica-Bold").fontSize(10.5).fillColor(colors.navy).text(text(entry.author_name));
    if (text(entry.author_role)) doc.font("Helvetica").fontSize(9.5).fillColor(colors.muted).text(text(entry.author_role));
    doc.moveDown(0.7);
  }
};

const renderMetadata = (doc: PDFKit.PDFDocument, entry: ManagedPdfEntry) => {
  const pairs = [
    ["Published", entry.published_at], ["Category", entry.category_name], ["Journal", entry.journal_title],
    ["Volume", entry.volume], ["Issue", entry.issue], ["Pages", entry.page_range], ["DOI", entry.doi],
    ["Licence", entry.license_label], ["Peer review", entry.peer_review_status],
    ["Topic", entry.topic], ["Reading time", entry.duration_label],
  ].filter((pair) => text(pair[1]));
  if (!pairs.length) return;
  const value = pairs.map(([label, item]) => `${label}: ${text(item)}`).join("   |   ");
  doc.font("Helvetica").fontSize(8.8).fillColor(colors.muted).text(value, { lineGap: 2 }).moveDown(0.8);
};

const renderDeclarations = (doc: PDFKit.PDFDocument, entry: ManagedPdfEntry) => {
  const declarations = [
    ["Data availability", entry.data_availability], ["Ethics statement", entry.ethics_statement],
    ["Author contributions", entry.author_contributions], ["Funding", entry.funding_statement],
    ["Competing interests", entry.conflict_statement], ["Acknowledgements", entry.acknowledgements],
  ].filter((pair) => text(pair[1]));
  if (!declarations.length) return;
  sectionLabel(doc, "Declarations");
  for (const [label, value] of declarations) {
    ensureSpace(doc, 35);
    doc.font("Helvetica-Bold").fontSize(10).fillColor(colors.navy).text(text(label));
    doc.font("Helvetica").fontSize(10).fillColor(colors.ink).text(text(value), { lineGap: 2 }).moveDown(0.5);
  }
};

const decoratePages = (doc: PDFKit.PDFDocument, logo: Buffer) => {
  const range = doc.bufferedPageRange();
  for (let index = range.start; index < range.start + range.count; index += 1) {
    doc.switchToPage(index);
    const currentX = doc.x;
    const currentY = doc.y;
    doc.save();
    doc.roundedRect(doc.page.margins.left, 17, 32, 32, 7).fill(colors.navy);
    doc.image(logo, doc.page.margins.left + 4, 21, { fit: [24, 24] });
    doc.font("Helvetica-Bold").fontSize(13).fillColor(colors.navy).text("GNSRL", doc.page.margins.left + 36, 26);
    doc.strokeColor(colors.line).moveTo(doc.page.margins.left, 53)
      .lineTo(doc.page.width - doc.page.margins.right, 53).stroke();
    const footerY = doc.page.height - 35;
    doc.strokeColor(colors.line).moveTo(doc.page.margins.left, footerY - 10)
      .lineTo(doc.page.width - doc.page.margins.right, footerY - 10).stroke();
    // PDFKit otherwise treats text inside the reserved footer margin as new body
    // content and silently appends a blank page. Temporarily open that margin only
    // while the fixed footer is drawn, then restore the content boundary.
    const bottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.font("Helvetica").fontSize(8.5).fillColor(colors.muted)
      .text("www.gnsrl.com", doc.page.margins.left, footerY, {
        width: pageWidth(doc), align: "center", lineBreak: false,
      });
    doc.text(`Page ${index - range.start + 1} of ${range.count}`, doc.page.margins.left, footerY, {
      width: pageWidth(doc), align: "right", lineBreak: false,
    });
    doc.page.margins.bottom = bottomMargin;
    doc.restore();
    doc.x = currentX;
    doc.y = currentY;
  }
};

/** Build the public, standardized and self-contained GNSRL PDF download. */
export const createManagedContentPdf = async (entry: ManagedPdfEntry, requestOrigin: string) => {
  const doc = new PDFDocument({
    size: "A4", bufferPages: true, compress: false,
    // Vercel bundles PDFKit into the serverless function. Supplying the
    // standard-font data explicitly prevents PDFKit from performing its
    // package-internal `#standard-fonts/*` lookup at runtime.
    font: managedPdfFonts.regular as unknown as string,
    margins: { top: 72, right: 54, bottom: 62, left: 54 },
    info: { Title: text(entry.header), Author: "GNSRL", Subject: labelFor(text(entry.kind)), Creator: "GNSRL" },
  });
  doc.registerFont("Helvetica", managedPdfFonts.regular as never);
  doc.registerFont("Helvetica-Bold", managedPdfFonts.bold as never);
  doc.registerFont("Helvetica-Oblique", managedPdfFonts.oblique as never);
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const completed = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const origins = [requestOrigin, text(process.env.PUBLIC_SITE_URL)].filter(Boolean);
  const logo = await managedPdfImage("/images/shared/brand/gnsrl-primary-logo.png", origins);

  doc.font("Helvetica-Bold").fontSize(9).fillColor(colors.orange)
    .text(`GNSRL ${labelFor(text(entry.kind))}`, { characterSpacing: 1.2 }).moveDown(0.7);
  doc.font("Helvetica-Bold").fontSize(27).fillColor(colors.navy)
    .text(text(entry.header), { lineGap: 4 }).moveDown(0.5);
  renderAuthors(doc, entry);
  renderMetadata(doc, entry);
  if (text(entry.image_url)) await renderBlock(doc, { type: "image", src: text(entry.image_url), alt: text(entry.header) }, origins);
  if (text(entry.description)) {
    sectionLabel(doc, entry.kind === "publication" ? "Abstract" : "Overview");
    await renderBlocks(doc, text(entry.description), origins);
  }
  const keywords = Array.isArray(entry.keywords) ? entry.keywords.map(text).filter(Boolean) : [];
  if (keywords.length) {
    sectionLabel(doc, "Keywords");
    doc.font("Helvetica").fontSize(10).fillColor(colors.ink).text(keywords.join("  •  "), { lineGap: 2 }).moveDown(0.5);
  }
  if (text(entry.content)) {
    sectionLabel(doc, entry.kind === "insight" && entry.content_type === "interview" ? "The conversation" : "Content");
    await renderBlocks(doc, text(entry.content), origins);
  }
  renderDeclarations(doc, entry);
  if (text(entry.references_html)) {
    sectionLabel(doc, "References");
    await renderBlocks(doc, text(entry.references_html), origins);
  }
  if (text(entry.citation_text)) {
    sectionLabel(doc, "Citation");
    doc.font("Helvetica").fontSize(9.5).fillColor(colors.ink).text(text(entry.citation_text), { lineGap: 2 });
  }
  decoratePages(doc, logo.buffer);
  doc.end();
  return completed;
};
