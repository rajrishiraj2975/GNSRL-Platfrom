import { afterEach, describe, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";

import { reorderContentShowcase } from "../../app/admin/api";
import { orderedIdsAfterShowcaseDrop, showcaseSelectionIntent } from "../../app/admin/components/ShowcasePlacementActions";

afterEach(() => vi.unstubAllGlobals());

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("showcase drag ordering", () => {
  test("moves a placed record back to Search only from the display dropdown", () => {
    expect(showcaseSelectionIntent("", true)).toBe("remove");
    expect(showcaseSelectionIntent("", false)).toBe("none");
    expect(showcaseSelectionIntent("current_research", true)).toBe("place");
    expect(showcaseSelectionIntent("latest_research", false)).toBe("place");
    expect(showcaseSelectionIntent("featured", true)).toBe("place");
    expect(showcaseSelectionIntent("featured", false)).toBe("place");
  });

  test("moves a dragged record before the target", () => {
    expect(orderedIdsAfterShowcaseDrop([1, 2, 3, 4], 4, 2, false)).toEqual([1, 4, 2, 3]);
  });

  test("moves a dragged record after the target", () => {
    expect(orderedIdsAfterShowcaseDrop([1, 2, 3, 4], 1, 3, true)).toEqual([2, 3, 1, 4]);
  });

  test("preserves every ID exactly once when moving down", () => {
    const reordered = orderedIdsAfterShowcaseDrop([9, 4, 7, 2], 4, 2, true);
    expect(reordered).toEqual([9, 7, 2, 4]);
    expect(new Set(reordered).size).toBe(4);
  });

  test("keeps the order when dropped onto itself", () => {
    expect(orderedIdsAfterShowcaseDrop([1, 2, 3], 2, 2, true)).toEqual([1, 2, 3]);
  });

  test("does not invent records for a stale drag payload", () => {
    expect(orderedIdsAfterShowcaseDrop([1, 2, 3], 99, 2, false)).toEqual([1, 2, 3]);
    expect(orderedIdsAfterShowcaseDrop([1, 2, 3], 1, 99, false)).toEqual([1, 2, 3]);
  });

  test("sends the exact ordered IDs to the placement reorder API", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ kind: "insight", items: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    await reorderContentShowcase("insight", "featured", [3, 1, 2], "admin-token");

    expect(fetchMock).toHaveBeenCalledWith("/api/admin/content-placements/reorder", {
      method: "PUT",
      headers: expect.objectContaining({
        Authorization: "Bearer admin-token",
        "Content-Type": "application/json",
      }),
      body: JSON.stringify({ kind: "insight", section: "featured", content_ids: [3, 1, 2] }),
    });
  });

  test("uses visible arrow and labelled drag controls instead of an unexplained grip button", () => {
    const component = source("../../app/admin/components/ShowcasePlacementActions.tsx");
    const insightManager = source("../../app/admin/components/InsightsManagerPanel.tsx");
    const libraryManager = source("../../app/admin/components/ContentManagerPanel.tsx");
    const styles = source("../../app/admin/styles/admin-v35.css");

    expect(component).not.toContain("GripVertical");
    expect(component).toContain("Position ${index + 1} of ${ordered.length}");
    expect(component).toContain('className="showcaseInlineOrder"');
    expect(component).toContain('title="Move up"');
    expect(component).toContain('title="Move down"');
    expect(insightManager).toContain("Public display");
    expect(libraryManager).toContain("Public display");
    expect(styles).toContain(".contentDisplayCell");
    expect(styles).toContain(".showcaseInlineOrder");
    expect(styles).toContain(".showcaseDragHandle");
    expect(styles).toContain(".contentAdminTable.insightAdminTable > .adminDataHeader");
  });

  test("gives the shared Library and Insights capacity popup a clear dismissal path", () => {
    const component = source("../../app/admin/components/ShowcasePlacementActions.tsx");
    const styles = source("../../app/admin/styles/admin-v35.css");

    expect(component).toContain('aria-label="Close section replacement"');
    expect(component).toContain('title="Close"');
    expect(component).toContain('if (event.key === "Escape") closeReplacement()');
    expect(component).toContain('setPendingSection("")');
    expect(component).toContain("setReplacementId(0)");
    expect(styles).toContain(".showcaseReplacementClose");
  });
});
