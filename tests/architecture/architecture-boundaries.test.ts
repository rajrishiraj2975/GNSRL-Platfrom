import { describe, expect, it } from "vitest";
import {
  evaluateImportBoundary,
  importSpecifiers,
  resolveProjectImport,
} from "../../scripts/lib/architecture-boundaries.mjs";

describe("architecture boundaries", () => {
  it("blocks frontend imports of backend internals", () => {
    expect(evaluateImportBoundary("app/admin/page.tsx", "../../backend/vercel/database").status).toBe("deny");
    expect(evaluateImportBoundary("app/admin/page.tsx", "../api/_backend/bridge").status).toBe("deny");
  });

  it("allows the explicitly documented legacy API bridge", () => {
    expect(evaluateImportBoundary("app/api/[...path]/route.ts", "../../../backend/vercel/publicRoutes").status).toBe("allow");
    expect(evaluateImportBoundary("app/api/_backend/bridge.ts", "../../../backend/vercel/database").status).toBe("allow");
  });

  it("blocks new API routes from coupling to backend internals", () => {
    expect(evaluateImportBoundary("app/api/new/route.ts", "../../../backend/vercel/database").status).toBe("deny");
  });

  it("tracks existing backend-to-app data dependencies without allowing new ones", () => {
    expect(evaluateImportBoundary("backend/vercel/databaseSeeds.ts", "../../app/data/programContent").status).toBe("legacy");
    expect(evaluateImportBoundary("backend/vercel/newModule.ts", "../../app/data/programContent").status).toBe("deny");
  });

  it("blocks shared packages from importing either application", () => {
    expect(evaluateImportBoundary("packages/contracts/src/index.ts", "../../../app/types/content").status).toBe("deny");
    expect(evaluateImportBoundary("packages/contracts/src/index.ts", "../../../backend/vercel/http").status).toBe("deny");
  });

  it("resolves aliases and extracts static, dynamic, and exported imports", () => {
    expect(resolveProjectImport("app/admin/page.tsx", "@/backend/vercel/http")).toBe("backend/vercel/http");
    expect(importSpecifiers(`
      import value from "./one";
      export type { Example } from "./two";
      const lazy = import("./three");
    `)).toEqual(expect.arrayContaining(["./one", "./two", "./three"]));
  });
});
