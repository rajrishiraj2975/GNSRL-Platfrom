import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

interface VercelConfiguration {
  crons?: Array<{ path: string; schedule: string }>;
}

describe("Vercel Hobby deployment configuration", () => {
  test("runs every scheduled worker no more than once per day", () => {
    const configuration = JSON.parse(
      readFileSync(new URL("../../vercel.json", import.meta.url), "utf8"),
    ) as VercelConfiguration;

    expect(configuration.crons).toEqual([
      { path: "/api/cron/email", schedule: "0 1 * * *" },
      { path: "/api/cron/insights-news", schedule: "0 2 * * *" },
    ]);
  });
});
