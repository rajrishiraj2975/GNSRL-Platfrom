import { mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const avifSettings = { chromaSubsampling: "4:4:4", effort: 4, quality: 55 };
const webpSettings = { alphaQuality: 90, effort: 4, quality: 78, smartSubsample: true };

const outputPath = (publicPath) => path.join(root, "public", publicPath.replace(/^\//, ""));

const renderVariant = async (source, variant, format, trim = false, extract) => {
  const destination = outputPath(variant.src);
  await mkdir(path.dirname(destination), { recursive: true });
  let pipeline = sharp(source).rotate();
  if (extract) pipeline = pipeline.extract(extract);
  if (trim) pipeline = pipeline.trim({ background: { alpha: 0, b: 0, g: 0, r: 0 } });
  pipeline = pipeline.resize({ fit: "inside", width: variant.width, withoutEnlargement: true });
  if (format === "avif") await pipeline.avif(avifSettings).toFile(destination);
  else await pipeline.webp(webpSettings).toFile(destination);
  return (await stat(destination)).size;
};

export const optimizeImageManifest = async (manifestFile, label) => {
  const manifestPath = path.join(root, "app", "data", manifestFile);
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  let generatedBytes = 0;
  let generatedFiles = 0;

  for (const [name, asset] of Object.entries(manifest)) {
    const source = path.join(root, asset.source);
    for (const variant of asset.avif ?? []) {
      generatedBytes += await renderVariant(source, variant, "avif", asset.trim, asset.extract);
      generatedFiles += 1;
    }
    for (const variant of asset.webp) {
      generatedBytes += await renderVariant(source, variant, "webp", asset.trim, asset.extract);
      generatedFiles += 1;
    }
    console.log(`Optimized ${name}`);
  }

  console.log(`Generated ${generatedFiles} ${label} variants (${(generatedBytes / 1024 / 1024).toFixed(2)} MB total).`);
};
