import { access, readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const projectRoot = process.cwd();
const appRoot = path.join(projectRoot, "app");
const imagesRoot = path.join(projectRoot, "public", "images");
const sourceExtensions = new Set([".css", ".json", ".ts", ".tsx"]);
const imageExtensions = new Set([".avif", ".gif", ".jpeg", ".jpg", ".png", ".svg", ".webp"]);
const maximumPublicImageBytes = 1_500_000;

const collectFiles = async (directory, allowedExtensions) => {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectFiles(filename, allowedExtensions));
    else if (allowedExtensions.has(path.extname(entry.name).toLowerCase())) files.push(filename);
  }
  return files;
};

const referencedImages = new Set();
const referencePattern = /["'(](\/images\/[a-zA-Z0-9_./-]+\.(?:avif|gif|jpe?g|png|svg|webp))/g;
for (const sourceFile of await collectFiles(appRoot, sourceExtensions)) {
  const source = await readFile(sourceFile, "utf8");
  for (const match of source.matchAll(referencePattern)) referencedImages.add(match[1]);
}

const missingImages = [];
for (const reference of referencedImages) {
  try {
    await access(path.join(projectRoot, "public", reference));
  } catch {
    missingImages.push(reference);
  }
}

const existingImages = await collectFiles(imagesRoot, imageExtensions);
const unusedImages = existingImages
  .map((filename) => `/${path.relative(path.join(projectRoot, "public"), filename)}`)
  .filter((reference) => !referencedImages.has(reference));
const oversizedImages = [];
for (const filename of existingImages) {
  const size = (await stat(filename)).size;
  if (size > maximumPublicImageBytes) {
    oversizedImages.push(`${path.relative(projectRoot, filename)}: ${(size / 1_000_000).toFixed(2)} MB`);
  }
}

if (missingImages.length || unusedImages.length || oversizedImages.length) {
  if (missingImages.length) console.error(`Missing image files:\n${missingImages.join("\n")}`);
  if (unusedImages.length) console.error(`Unused image files:\n${unusedImages.join("\n")}`);
  if (oversizedImages.length) console.error(`Public images over 1.5 MB:\n${oversizedImages.join("\n")}`);
  process.exit(1);
}
console.log(`Asset check passed: ${existingImages.length} named images are present and referenced.`);
