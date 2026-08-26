import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("Insight content navigation", () => {
  test("opens every Insight, Interview and News content record in a new page", () => {
    const directory = source("../../app/components/InsightsDirectory.tsx");
    expect(directory).toContain("`/insights/${entry.slug}`");
    expect(directory.match(/target="_blank"/g)).toHaveLength(2);
    expect(directory.match(/rel="noopener noreferrer"/g)).toHaveLength(2);
  });

  test("keeps the dedicated Insight detail route available for internal records", () => {
    const route = source("../../app/insights/[slug]/page.tsx");
    expect(route).toContain("<InsightDetailPage slug={slug} />");
  });
});
