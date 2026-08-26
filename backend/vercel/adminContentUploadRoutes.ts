import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import mammoth from "mammoth";
import { managedRichHtml } from "../../app/data/richText";
import { ApiError, json } from "./http";
import { authorizeAnyPermission, authorizePermission } from "./security";
import { normalizeDocxListHierarchy } from "./docxListHierarchy";
import { extractScholarlySections, groupImportedFigures } from "./docxScholarlyExtraction";

const blobStorageAvailable = () => Boolean(
  process.env.BLOB_READ_WRITE_TOKEN
  || (process.env.VERCEL_OIDC_TOKEN && process.env.BLOB_STORE_ID),
);

const retainLibraryFile = async (pathname: string, data: Buffer, contentType: string) => {
  if (blobStorageAvailable()) {
    const { put } = await import("@vercel/blob");
    const saved = await put(pathname, data, {
      access: "public",
      addRandomSuffix: true,
      contentType,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
    return saved.url;
  }
  if (process.env.VERCEL) {
    throw new ApiError(503, "Connect Vercel Blob before uploading Library manuscripts");
  }
  const safePath = pathname.split("/").map((part) => part.replace(/[^a-zA-Z0-9._-]+/g, "-") || "file").join("/");
  const extensionIndex = safePath.lastIndexOf(".");
  const uniquePath = extensionIndex > safePath.lastIndexOf("/")
    ? `${safePath.slice(0, extensionIndex)}-${randomUUID()}${safePath.slice(extensionIndex)}`
    : `${safePath}-${randomUUID()}`;
  const target = join(process.cwd(), "public", "uploads", uniquePath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, data);
  return `/uploads/${uniquePath}`;
};

export const handleAdminContentUploadRoutes = async (request: Request, path: string) => {
  if (request.method === "POST" && path === "admin/uploads") {
    await authorizeAnyPermission(request, [
      "content.program.create_edit",
      "content.library.create_edit",
      "content.insight.create_edit",
      "membership.member.edit",
    ]);
    if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.VERCEL_OIDC_TOKEN) {
      throw new ApiError(503, "Vercel Blob is not connected to this project");
    }
    const form = await request.formData();
    const image = form.get("image");
    if (!(image instanceof File)) throw new ApiError(422, "An image is required");
    const extensions: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    };
    const extension = extensions[image.type];
    if (!extension) throw new ApiError(415, "Upload a JPG, PNG or WebP image");
    const maximumBytes = Math.min(4 * 1024 * 1024, Number(process.env.MAX_UPLOAD_BYTES ?? 4 * 1024 * 1024));
    if (image.size > maximumBytes) throw new ApiError(413, "Image exceeds the 4 MB upload limit");
    const { put } = await import("@vercel/blob");
    const saved = await put(`managed-content/image.${extension}`, image, {
      access: "public",
      addRandomSuffix: true,
      contentType: image.type,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
    return json({ url: saved.url }, 201);
  }

  if (request.method === "POST" && path === "admin/document-uploads") {
    await authorizePermission(request, "content.library.create_edit");
    const form = await request.formData();
    const document = form.get("document");
    if (!(document instanceof File)) throw new ApiError(422, "A Word document is required");
    if (document.type !== "application/vnd.openxmlformats-officedocument.wordprocessingml.document" && !document.name.toLowerCase().endsWith(".docx")) {
      throw new ApiError(415, "Upload a DOCX Word document");
    }
    const maximumBytes = 20 * 1024 * 1024;
    if (document.size > maximumBytes) throw new ApiError(413, "Document exceeds the 20 MB upload limit");
    const documentBuffer = Buffer.from(await document.arrayBuffer());
    const safeName = document.name.replace(/[^a-zA-Z0-9._-]+/g, "-");
    const documentUrl = await retainLibraryFile(`research-library/${safeName}`, documentBuffer, document.type);
    let imageCount = 0;
    const conversionBuffer = await normalizeDocxListHierarchy(documentBuffer);
    const converted = await mammoth.convertToHtml(
      { buffer: conversionBuffer },
      {
        styleMap: [
          "p[style-name='Title'] => h1:fresh",
          "p[style-name='Heading 1'] => h2:fresh",
          "p[style-name='Heading 2'] => h3:fresh",
          "p[style-name='Heading 3'] => h4:fresh",
          "p[style-name='Caption'] => figcaption:fresh",
        ],
        convertImage: mammoth.images.imgElement(async (image: { contentType: string; readAsBuffer: () => Promise<Buffer> }) => {
          imageCount += 1;
          const extension = ({ "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/svg+xml": "svg" } as Record<string, string>)[image.contentType] ?? "bin";
          const imageUrl = await retainLibraryFile(
            `research-library/assets/${safeName.replace(/\.docx$/i, "")}-figure-${imageCount}.${extension}`,
            await image.readAsBuffer(),
            image.contentType,
          );
          return { src: imageUrl, alt: `Figure ${imageCount}` };
        }),
      },
    );
    const importedHtml = groupImportedFigures(converted.value);
    const sections = extractScholarlySections(importedHtml);
    const contentHtml = managedRichHtml(sections.contentHtml);
    const abstractHtml = managedRichHtml(sections.abstractHtml);
    const referencesHtml = managedRichHtml(sections.referencesHtml);
    const tableCount = (contentHtml.match(/<table\b/gi) ?? []).length;
    return json({
      url: documentUrl, file_name: document.name, size: document.size,
      title: sections.title, authors: sections.authors, abstract_html: abstractHtml,
      keywords: sections.keywords, content_html: contentHtml, references_html: referencesHtml,
      image_count: imageCount, table_count: tableCount,
      conversion_messages: converted.messages.map((message) => message.message),
    }, 201);
  }

  return undefined;
};
