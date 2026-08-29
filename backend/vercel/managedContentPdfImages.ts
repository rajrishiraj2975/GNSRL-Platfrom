import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import sharp from "sharp";

const maximumImageBytes = 10 * 1024 * 1024;
const publicRoot = resolve(process.cwd(), "public");

const localImage = async (pathname: string) => {
  const cleanPath = decodeURIComponent(pathname.split(/[?#]/)[0]);
  const candidate = resolve(publicRoot, `.${cleanPath.startsWith("/") ? cleanPath : `/${cleanPath}`}`);
  if (candidate !== publicRoot && !candidate.startsWith(`${publicRoot}${sep}`)) {
    throw new Error("PDF image path is outside the public asset directory");
  }
  return readFile(candidate);
};

const trustedRemoteHost = (hostname: string, allowedOrigins: readonly string[]) => {
  const host = hostname.toLowerCase();
  if (host.endsWith(".public.blob.vercel-storage.com") || host.endsWith(".blob.vercel-storage.com")) return true;
  return allowedOrigins.some((origin) => {
    try { return new URL(origin).hostname.toLowerCase() === host; } catch { return false; }
  });
};

const remoteImage = async (source: string, allowedOrigins: readonly string[]) => {
  const url = new URL(source);
  if (url.protocol !== "https:" || !trustedRemoteHost(url.hostname, allowedOrigins)) {
    throw new Error("PDF images must come from GNSRL or its managed Vercel Blob store");
  }
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`PDF image could not be loaded (${response.status})`);
  const declaredSize = Number(response.headers.get("content-length") || 0);
  if (declaredSize > maximumImageBytes) throw new Error("PDF image exceeds the 10 MB safety limit");
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > maximumImageBytes) throw new Error("PDF image exceeds the 10 MB safety limit");
  return buffer;
};

/** Rasterize managed images so PNG, JPG, WebP, GIF and SVG are safely embedded. */
export const managedPdfImage = async (source: string, allowedOrigins: readonly string[]) => {
  let raw: Buffer;
  if (/^https?:\/\//i.test(source)) {
    raw = await remoteImage(source, allowedOrigins);
  } else {
    try {
      raw = await localImage(source);
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
      const origin = allowedOrigins.find((candidate) => {
        try { return ["http:", "https:"].includes(new URL(candidate).protocol); } catch { return false; }
      });
      if (!origin) throw error;
      raw = await remoteImage(new URL(source, origin).toString(), allowedOrigins);
    }
  }
  const converted = await sharp(raw, { limitInputPixels: 40_000_000, animated: false })
    .rotate()
    .resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toBuffer({ resolveWithObject: true });
  return { buffer: converted.data, width: converted.info.width, height: converted.info.height };
};
