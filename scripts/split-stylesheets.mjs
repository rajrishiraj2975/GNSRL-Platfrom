import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const maximumPartLines = 400;
const stylesheets = process.argv.slice(2);

const splitTopLevelBlocks = (source) => {
  const blocks = [];
  let blockStart = 0;
  let depth = 0;
  let quote = "";
  let escaped = false;
  let inComment = false;

  for (let index = 0; index < source.length; index += 1) {
    const current = source[index];
    const next = source[index + 1];

    if (inComment) {
      if (current === "*" && next === "/") {
        inComment = false;
        index += 1;
      }
      continue;
    }
    if (!quote && current === "/" && next === "*") {
      inComment = true;
      index += 1;
      continue;
    }
    if (quote) {
      if (escaped) escaped = false;
      else if (current === "\\") escaped = true;
      else if (current === quote) quote = "";
      continue;
    }
    if (current === '"' || current === "'") {
      quote = current;
      continue;
    }
    if (current === "{") depth += 1;
    if (current === "}") {
      depth -= 1;
      if (depth === 0) {
        blocks.push(source.slice(blockStart, index + 1).trim());
        blockStart = index + 1;
      }
    }
    if (current === ";" && depth === 0) {
      blocks.push(source.slice(blockStart, index + 1).trim());
      blockStart = index + 1;
    }
  }

  const remainder = source.slice(blockStart).trim();
  if (remainder) blocks.push(remainder);
  return blocks.filter(Boolean);
};

const lineCount = (value) => value.split(/\r?\n/).length;

for (const stylesheet of stylesheets) {
  const source = await readFile(stylesheet, "utf8");
  const blocks = splitTopLevelBlocks(source);
  const parts = [];
  let current = [];
  let currentLines = 0;

  for (const block of blocks) {
    const blockLines = lineCount(block) + 2;
    if (current.length && currentLines + blockLines > maximumPartLines) {
      parts.push(current.join("\n\n"));
      current = [];
      currentLines = 0;
    }
    current.push(block);
    currentLines += blockLines;
  }
  if (current.length) parts.push(current.join("\n\n"));

  if (parts.length < 2) continue;
  const extension = path.extname(stylesheet);
  const stem = stylesheet.slice(0, -extension.length);
  const imports = [];
  for (const [index, part] of parts.entries()) {
    const partPath = `${stem}.part-${index + 1}${extension}`;
    await writeFile(partPath, `${part}\n`, "utf8");
    imports.push(`@import "./${path.basename(partPath)}";`);
  }
  await writeFile(stylesheet, `${imports.join("\n")}\n`, "utf8");
  console.log(`${stylesheet}: ${parts.length} responsibility-focused parts`);
}
