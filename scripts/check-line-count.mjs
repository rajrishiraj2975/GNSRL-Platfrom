import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const projectRoot = process.cwd();
const codeExtensions = new Set([".cjs", ".css", ".js", ".mjs", ".ts", ".tsx"]);
const ignoredDirectories = new Set([
  ".git",
  ".next",
  ".output",
  ".pytest_cache",
  ".ruff_cache",
  ".vinext",
  ".vercel",
  ".wrangler",
  "dist",
  ".venv",
  "node_modules",
]);
const maximumLines = 450;

const collectCodeFiles = async (directory) => {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && ignoredDirectories.has(entry.name)) continue;
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) files.push(...await collectCodeFiles(absolutePath));
    } else if (codeExtensions.has(path.extname(entry.name))) {
      files.push(absolutePath);
    }
  }
  return files;
};

const productionRoots = ["app", "backend/vercel", "scripts"];
const codeFiles = (await Promise.all(productionRoots.map((root) => collectCodeFiles(path.join(projectRoot, root))))).flat();
const violations = [];
for (const filename of codeFiles) {
  const lineCount = (await readFile(filename, "utf8")).split(/\r?\n/).length;
  if (lineCount > maximumLines) {
    violations.push(`${path.relative(projectRoot, filename)}: ${lineCount}/${maximumLines} lines`);
  }
}

if (violations.length) {
  console.error(`Code files over their responsibility-specific budgets:\n${violations.join("\n")}`);
  process.exit(1);
}
console.log("Line-count check passed: every deployed frontend, API, stylesheet, and build script is at or below 450 lines.");
