import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { evaluateImportBoundary, importSpecifiers } from "./lib/architecture-boundaries.mjs";

const sourceExtensions = new Set([".js", ".jsx", ".mjs", ".ts", ".tsx"]);
const ignoredDirectories = new Set([".git", ".next", ".output", ".turbo", ".vinext", "dist", "node_modules"]);

const collectSourceFiles = async (directory) => {
  const collected = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (ignoredDirectories.has(entry.name)) continue;
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) collected.push(...await collectSourceFiles(filename));
    if (entry.isFile() && sourceExtensions.has(path.extname(entry.name))) collected.push(filename);
  }
  return collected;
};

export const runArchitectureCheck = async (projectRoot = process.cwd()) => {
  const roots = ["app", "backend", "packages"];
  const files = (await Promise.all(roots.map(async (root) => {
    try {
      return await collectSourceFiles(path.join(projectRoot, root));
    } catch (error) {
      if (error && typeof error === "object" && error.code === "ENOENT") return [];
      throw error;
    }
  }))).flat();
  const violations = [];
  const legacyDependencies = [];

  for (const filename of files) {
    const importer = path.relative(projectRoot, filename).split(path.sep).join("/");
    const source = await readFile(filename, "utf8");
    for (const specifier of importSpecifiers(source)) {
      const decision = evaluateImportBoundary(importer, specifier);
      const detail = `${importer} imports ${specifier}: ${decision.reason ?? ""}`.trim();
      if (decision.status === "deny") violations.push(detail);
      if (decision.status === "legacy") legacyDependencies.push(detail);
    }
  }

  return { filesChecked: files.length, violations, legacyDependencies };
};

const isDirectInvocation = process.argv[1]
  && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectInvocation) {
  const result = await runArchitectureCheck();
  if (result.violations.length) {
    console.error(`Architecture boundary violations:\n${result.violations.join("\n")}`);
    process.exitCode = 1;
  } else {
    console.log(`Architecture boundaries passed for ${result.filesChecked} source files.`);
    if (result.legacyDependencies.length) {
      console.log(`${result.legacyDependencies.length} documented legacy dependencies remain; new ones are blocked.`);
    }
  }
}
