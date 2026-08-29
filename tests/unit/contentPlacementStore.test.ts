import { describe, expect, test } from "vitest";
import type { ContentPlacementItem } from "../../backend/modules/content/contentPlacement";
import {
  normalizePlacementBoard,
  placementStatements,
} from "../../backend/vercel/contentPlacementStore";

const libraryItem = (
  id: number,
  section: ContentPlacementItem["showcaseSection"],
  position: number | null,
): ContentPlacementItem => ({
  id,
  kind: "library",
  isPublished: true,
  isSearchable: true,
  showcaseSection: section,
  position,
});

describe("content placement persistence", () => {
  test("normalizes legacy gaps independently in Current and Latest Research", () => {
    const normalized = normalizePlacementBoard([
      libraryItem(1, "current_research", 4),
      libraryItem(2, "current_research", 8),
      libraryItem(3, "latest_research", 9),
      libraryItem(4, null, null),
    ]);

    expect(normalized.map(({ id, showcaseSection, position }) => ({ id, showcaseSection, position })))
      .toEqual([
        { id: 1, showcaseSection: "current_research", position: 1 },
        { id: 2, showcaseSection: "current_research", position: 2 },
        { id: 3, showcaseSection: "latest_research", position: 1 },
        { id: 4, showcaseSection: null, position: null },
      ]);
  });

  test("rewrites the complete Library placement board before inserting clean ranks", () => {
    const statements = placementStatements("publication", [
      libraryItem(1, "current_research", 1),
      libraryItem(2, "latest_research", 1),
      libraryItem(3, null, null),
    ], 41);

    expect(statements).toHaveLength(3);
    const reset = statements[0];
    const inserts = statements.slice(1);
    expect(typeof reset).toBe("object");
    expect(reset).toMatchObject({
      args: ["library.current", "library.latest", "publication"],
    });
    expect(String(typeof reset === "string" ? reset : reset.sql)).toContain("DELETE FROM content_placements");
    expect(inserts.map((statement) => typeof statement === "string" ? [] : statement.args)).toEqual([
      [1, "library.current", 1, 41],
      [2, "library.latest", 1, 41],
    ]);
  });
});
