import path from "node:path";

const legacyBackendDataImports = new Set([
  "backend/vercel/adminContentRouteSupport.ts->app/data/contentTaxonomy",
  "backend/vercel/adminContentUploadRoutes.ts->app/data/richText",
  "backend/vercel/adminMembershipRoutes.ts->app/data/membershipForm",
  "backend/vercel/databaseSeeds.ts->app/data/contentTaxonomy",
  "backend/vercel/databaseSeeds.ts->app/data/demoTeam",
  "backend/vercel/databaseSeeds.ts->app/data/insightContent",
  "backend/vercel/databaseSeeds.ts->app/data/programContent",
  "backend/vercel/databaseSeeds.ts->app/data/publicationContent",
  "backend/vercel/serializers.ts->app/data/contact",
  "backend/vercel/serializers.ts->app/data/membershipForm",
  "backend/vercel/siteDatabase.ts->app/data/contact",
  "backend/vercel/siteDatabase.ts->app/data/membershipForm",
]);

const serverBackendBridges = new Set([
  "app/api/[...path]/route.ts",
  "app/api/_backend/bridge.ts",
]);

const trimKnownExtension = (filename) => filename.replace(/\.(?:[cm]?[jt]sx?|json)$/u, "");

export const resolveProjectImport = (importer, specifier) => {
  if (specifier.startsWith("@/")) return trimKnownExtension(specifier.slice(2));
  if (!specifier.startsWith(".")) return undefined;
  return trimKnownExtension(path.posix.normalize(path.posix.join(path.posix.dirname(importer), specifier)));
};

export const evaluateImportBoundary = (importer, specifier) => {
  const target = resolveProjectImport(importer, specifier);
  if (!target) return { status: "allow" };

  const isShared = importer.startsWith("packages/");
  const isBackend = importer.startsWith("backend/");
  const isApiRoute = importer.startsWith("app/api/");
  const isFrontend = importer.startsWith("app/") && !isApiRoute;
  const targetsApplication = target === "app" || target.startsWith("app/");
  const targetsBackend = target === "backend" || target.startsWith("backend/");
  const targetsServerBridge = target === "app/api/_backend/bridge";

  if (isShared && (targetsApplication || targetsBackend)) {
    return {
      status: "deny",
      reason: "shared packages must not import application or backend internals",
    };
  }

  if (isFrontend && targetsBackend) {
    return {
      status: "deny",
      reason: "frontend code must use an API client instead of backend internals",
    };
  }

  if (isFrontend && targetsServerBridge) {
    return {
      status: "deny",
      reason: "frontend code must not import the server-only backend bridge",
    };
  }

  if (isApiRoute && targetsBackend && !serverBackendBridges.has(importer)) {
    return {
      status: "deny",
      reason: "only a documented server API bridge may import the existing backend",
    };
  }

  if (isBackend && targetsApplication) {
    const key = `${importer}->${target}`;
    if (legacyBackendDataImports.has(key)) {
      return {
        status: "legacy",
        reason: "grandfathered dependency to be moved into a shared contract or module",
      };
    }
    return {
      status: "deny",
      reason: "backend modules must not import frontend application files",
    };
  }

  return { status: "allow" };
};

export const importSpecifiers = (source) => {
  const values = new Set();
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?(?:[^"'`;]*?\s+from\s+)?["']([^"']+)["']/gu,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/gu,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/gu,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) values.add(match[1]);
  }
  return [...values];
};

export const knownLegacyBoundaryCount = legacyBackendDataImports.size;
