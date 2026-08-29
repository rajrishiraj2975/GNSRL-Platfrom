import { describe, expect, test } from "vitest";

import {
  assertContentPlacementIntegrity,
  contentPlacementChanges,
  moveContentWithinSection,
  parseContentShowcaseSection,
  placeContent,
  projectInsightPlacement,
  projectLibraryPlacement,
  removeContentPlacement,
  reorderContentSection,
  type ContentPlacementItem,
  type ContentShowcaseSection,
} from "../../backend/modules/content/contentPlacement";

const record = (
  id: number,
  values: Partial<ContentPlacementItem> = {},
): ContentPlacementItem => ({
  id,
  kind: "library",
  isPublished: true,
  isSearchable: true,
  showcaseSection: null,
  position: null,
  publishedAt: `2026-08-${String(id).padStart(2, "0")}`,
  ...values,
});

const placed = (
  id: number,
  section: ContentShowcaseSection,
  position: number,
  values: Partial<ContentPlacementItem> = {},
) => record(id, {
  kind: ["current_research", "latest_research"].includes(section) ? "library" : "insight",
  showcaseSection: section,
  position,
  ...values,
});

const ids = (items: readonly ContentPlacementItem[]) => items.map((item) => item.id);
const expectPlacementError = (callback: () => unknown, code: string) => {
  try {
    callback();
    throw new Error(`Expected placement error ${code}`);
  } catch (error) {
    expect(error).toMatchObject({ code });
  }
};

describe("Content placement integrity", () => {
  test("accepts only stable, known showcase codes", () => {
    expect(parseContentShowcaseSection("current_research")).toBe("current_research");
    expect(parseContentShowcaseSection("featured")).toBe("featured");
    expect(() => parseContentShowcaseSection("conversation")).toThrowError("Choose a valid public showcase section");
    expect(() => parseContentShowcaseSection("explore")).toThrowError("Choose a valid public showcase section");
    expect(() => parseContentShowcaseSection("Current Research")).toThrowError(
      "Choose a valid public showcase section",
    );
  });

  test("rejects duplicate slot positions", () => {
    expect(() => assertContentPlacementIntegrity([
      placed(1, "current_research", 1),
      placed(2, "current_research", 1),
    ])).toThrowError("A showcase section contains duplicate positions");
  });

  test("rejects gaps so every persisted section has stable contiguous ranks", () => {
    expect(() => assertContentPlacementIntegrity([
      placed(1, "latest_research", 1),
      placed(2, "latest_research", 3),
    ])).toThrowError("Showcase positions must be contiguous");
  });

  test("rejects duplicate records and positions on unplaced records", () => {
    expectPlacementError(() => assertContentPlacementIntegrity([record(1), record(1)]), "DUPLICATE_CONTENT_ID");
    expectPlacementError(() => assertContentPlacementIntegrity([record(2, { position: 1 })]), "ORPHANED_POSITION");
  });

  test("rejects public placement for unpublished or non-searchable content", () => {
    expectPlacementError(() => assertContentPlacementIntegrity([
      placed(1, "current_research", 1, { isPublished: false }),
    ]), "CONTENT_NOT_PUBLIC");
    expectPlacementError(() => assertContentPlacementIntegrity([
      placed(1, "current_research", 1, { isSearchable: false }),
    ]), "CONTENT_NOT_PUBLIC");
  });

  test("rejects more than four documents in either Library showcase", () => {
    expectPlacementError(() => assertContentPlacementIntegrity(
      Array.from({ length: 5 }, (_, index) => placed(index + 1, "current_research", index + 1)),
    ), "SECTION_OVER_CAPACITY");
    expectPlacementError(() => assertContentPlacementIntegrity(
      Array.from({ length: 5 }, (_, index) => placed(index + 1, "latest_research", index + 1)),
    ), "SECTION_OVER_CAPACITY");
  });
});

describe("Library placement", () => {
  test("shows four cards in each curated section and the newest eight in complete search", () => {
    const board = [
      ...Array.from({ length: 4 }, (_, index) => placed(index + 1, "current_research", index + 1)),
      ...Array.from({ length: 4 }, (_, index) => placed(index + 5, "latest_research", index + 1)),
      ...Array.from({ length: 5 }, (_, index) => record(index + 9)),
      record(14, { isPublished: false, isSearchable: false }),
    ];

    const projection = projectLibraryPlacement(board);

    expect(ids(projection.currentResearch.visible)).toEqual([1, 2, 3, 4]);
    expect(projection.currentResearch.total).toBe(4);
    expect(projection.currentResearch.hasMore).toBe(false);
    expect(ids(projection.latestResearch.visible)).toEqual([5, 6, 7, 8]);
    expect(projection.latestResearch.total).toBe(4);
    expect(projection.latestResearch.hasMore).toBe(false);
    expect(projection.completeSearch.total).toBe(13);
    expect(projection.completeSearch.initial).toHaveLength(8);
    expect(ids(projection.completeSearch.all)).toContain(4);
    expect(ids(projection.completeSearch.all)).toContain(13);
    expect(ids(projection.completeSearch.all)).not.toContain(14);
  });

  test("requires an explicit replacement when a four-document Library section is full", () => {
    const board = [
      ...Array.from({ length: 4 }, (_, index) => placed(index + 1, "current_research", index + 1)),
      record(5),
    ];
    expectPlacementError(() => placeContent(board, {
      itemId: 5,
      targetSection: "current_research",
    }), "REPLACEMENT_REQUIRED");

    const moved = placeContent(board, {
      itemId: 5,
      targetSection: "current_research",
      replaceItemId: 2,
    });

    expect(ids(moved.filter((item) => item.showcaseSection === "current_research").sort(byPosition))).toEqual([1, 5, 3, 4]);
    expect(moved.filter((item) => item.showcaseSection === "current_research").sort(byPosition).map((item) => item.position)).toEqual([1, 2, 3, 4]);
    expect(moved.find((item) => item.id === 2)).toMatchObject({
      showcaseSection: null,
      position: null,
    });
  });

  test("moves between two full Library sections without blocking and returns the replacement to Search List", () => {
    const board = [
      ...Array.from({ length: 4 }, (_, index) => placed(index + 1, "current_research", index + 1)),
      ...Array.from({ length: 4 }, (_, index) => placed(index + 5, "latest_research", index + 1)),
    ];
    const moved = placeContent(board, {
      itemId: 1,
      targetSection: "latest_research",
      replaceItemId: 5,
    });

    expect(ids(moved.filter((item) => item.showcaseSection === "current_research").sort(byPosition))).toEqual([2, 3, 4]);
    expect(ids(moved.filter((item) => item.showcaseSection === "latest_research").sort(byPosition))).toEqual([1, 6, 7, 8]);
    expect(moved.find((item) => item.id === 5)).toMatchObject({ showcaseSection: null, position: null });
  });

  test("supports drag placement at an explicit zero-based index", () => {
    const result = placeContent([
      placed(1, "latest_research", 1),
      placed(2, "latest_research", 2),
      record(3),
    ], { itemId: 3, targetSection: "latest_research", targetIndex: 1 });

    expect(ids(result.filter((item) => item.showcaseSection === "latest_research").sort(byPosition))).toEqual([1, 3, 2]);
  });
});

describe("Insight placement", () => {
  const featuredBoard = () => [
    placed(1, "featured", 1),
    placed(2, "featured", 2),
    record(3, { kind: "insight" }),
  ];

  test("never silently displaces a third Featured record", () => {
    expectPlacementError(() => placeContent(featuredBoard(), {
      itemId: 3,
      targetSection: "featured",
    }), "REPLACEMENT_REQUIRED");
  });

  test("uses an explicit replacement and normalises both Featured positions", () => {
    const result = placeContent(featuredBoard(), {
      itemId: 3,
      targetSection: "featured",
      replaceItemId: 2,
    });
    const featured = result.filter((item) => item.showcaseSection === "featured").sort(byPosition);

    expect(ids(featured)).toEqual([1, 3]);
    expect(featured.map((item) => item.position)).toEqual([1, 2]);
    expect(result.find((item) => item.id === 2)).toMatchObject({
      showcaseSection: null,
      position: null,
    });
  });

  test("rejects a replacement that is not in the full target section", () => {
    expectPlacementError(() => placeContent(featuredBoard(), {
      itemId: 3,
      targetSection: "featured",
      replaceItemId: 99,
    }), "INVALID_REPLACEMENT");
  });

  test("keeps only Featured curated and derives Explore directly from every searchable insight", () => {
    const board = [
      placed(1, "featured", 1),
      ...Array.from({ length: 10 }, (_, index) => record(index + 2, { kind: "insight" })),
      record(12, { kind: "insight", isPublished: false, isSearchable: false }),
    ];

    const projection = projectInsightPlacement(board);

    expect(ids(projection.featured.visible)).toEqual([1]);
    expect(projection.exploreAll.initial).toHaveLength(8);
    expect(projection.exploreAll.total).toBe(11);
    expect(ids(projection.exploreAll.all)).not.toContain(12);
  });
});

describe("Placement ordering operations", () => {
  const board = () => [
    placed(1, "current_research", 1),
    placed(2, "current_research", 2),
    placed(3, "current_research", 3),
    placed(4, "latest_research", 1),
  ];

  test("rejects duplicate, malformed and stale drag orders", () => {
    expectPlacementError(() => reorderContentSection(board(), "current_research", [1, 1, 3]), "INVALID_ORDER");
    expectPlacementError(() => reorderContentSection(board(), "current_research", [1, 2.5, 3]), "INVALID_ORDER");
    expectPlacementError(() => reorderContentSection(board(), "current_research", [1, 2, 9]), "STALE_ORDER");
  });

  test("persists an exact drag order with unique contiguous positions", () => {
    const result = reorderContentSection(board(), "current_research", [3, 1, 2]);
    const current = result.filter((item) => item.showcaseSection === "current_research").sort(byPosition);

    expect(ids(current)).toEqual([3, 1, 2]);
    expect(current.map((item) => item.position)).toEqual([1, 2, 3]);
    expect(result.find((item) => item.id === 4)?.position).toBe(1);
  });

  test("supports up/down controls and leaves boundary moves unchanged", () => {
    const moved = moveContentWithinSection(board(), 2, "earlier");
    expect(ids(moved.filter((item) => item.showcaseSection === "current_research").sort(byPosition))).toEqual([2, 1, 3]);

    const boundary = moveContentWithinSection(board(), 1, "earlier");
    expect(ids(boundary.filter((item) => item.showcaseSection === "current_research").sort(byPosition))).toEqual([1, 2, 3]);
  });

  test("removes placement without removing search eligibility and closes the rank gap", () => {
    const result = removeContentPlacement(board(), 2);
    expect(result.find((item) => item.id === 2)).toMatchObject({
      isPublished: true,
      isSearchable: true,
      showcaseSection: null,
      position: null,
    });
    expect(result.filter((item) => item.showcaseSection === "current_research").sort(byPosition).map((item) => item.position)).toEqual([1, 2]);
  });

  test("reports only persistence changes needed for one transactional update", () => {
    const before = board();
    const after = placeContent(before, { itemId: 2, targetSection: "latest_research" });

    expect(contentPlacementChanges(before, after)).toEqual([
      { id: 2, showcaseSection: "latest_research", position: 2 },
      { id: 3, showcaseSection: "current_research", position: 2 },
    ]);
  });

  test("refuses a partial persistence diff that could leave stale slots", () => {
    expectPlacementError(
      () => contentPlacementChanges(board(), board().slice(0, 3)),
      "PLACEMENT_CHANGE_SET_MISMATCH",
    );
  });
});

const byPosition = (left: ContentPlacementItem, right: ContentPlacementItem) => (
  Number(left.position) - Number(right.position)
);
