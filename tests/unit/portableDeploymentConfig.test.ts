import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const readProjectFile = (path: string) =>
  readFileSync(resolve(process.cwd(), path), "utf8");

describe("portable deployment configuration", () => {
  it("keeps Vercel and self-hosted builds independent", () => {
    const packageJson = JSON.parse(readProjectFile("package.json")) as {
      scripts: Record<string, string>;
    };
    const nextConfig = readProjectFile("next.config.ts");

    expect(packageJson.scripts.build).toBe("vinext build");
    expect(packageJson.scripts["build:self-hosted"]).toContain("GNSRL_SELF_HOSTED=1");
    expect(nextConfig).toContain('process.env.GNSRL_SELF_HOSTED === "1"');
  });

  it("creates a non-root standalone container with a health check", () => {
    const dockerfile = readProjectFile("Dockerfile");

    expect(dockerfile).toContain("npm run build:self-hosted");
    expect(dockerfile).toContain("/app/dist/standalone");
    expect(dockerfile).toContain("USER node");
    expect(dockerfile).toContain("/api/health");
    expect(dockerfile).toContain('CMD ["node", "server.js"]');
  });

  it("keeps secrets and mutable local data outside the image", () => {
    const dockerIgnore = readProjectFile(".dockerignore");

    expect(dockerIgnore).toContain(".env*");
    expect(dockerIgnore).toContain("backend/data");
    expect(dockerIgnore).toContain("backend/uploads");
    expect(dockerIgnore).toContain("deployment-data");
    expect(dockerIgnore).toContain("public/uploads");
  });

  it("dispatches committed workflow E-mails in the background and retains Cron retries", () => {
    const apiRoute = readProjectFile("app/api/[...path]/route.ts");
    const cronRoute = readProjectFile("app/api/cron/email/route.ts");

    expect(apiRoute).toContain('import { after } from "next/server"');
    expect(apiRoute).toContain("scheduleAutomaticEmailDelivery(request, path, response)");
    expect(apiRoute).toContain("await processDueEmailDeliveries()");
    expect(apiRoute.indexOf("withDatabaseTransaction")).toBeLessThan(
      apiRoute.lastIndexOf("scheduleAutomaticEmailDelivery(request, path, response)"),
    );
    expect(cronRoute).toContain("processDueEmailDeliveries");
    expect(cronRoute).toContain("CRON_SECRET");
  });

  it("reports Vercel, AWS and self-hosted runtime targets without separate source", () => {
    const apiRoute = readProjectFile("app/api/[...path]/route.ts");

    expect(apiRoute).toContain("process.env.VERCEL");
    expect(apiRoute).toContain("process.env.AWS_REGION");
    expect(apiRoute).toContain('"Self-hosted"');
    expect(apiRoute).toContain("target: deploymentTarget()");
  });
});
