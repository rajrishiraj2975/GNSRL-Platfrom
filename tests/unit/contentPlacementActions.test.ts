import { readFileSync } from "node:fs";
import { afterEach, describe, expect, test, vi } from "vitest";

import { changeContentPlacement } from "../../app/admin/api";
import { canUseStatusMove, statusMoveAction } from "../../app/admin/components/ContentPlacementActions";
import { entriesInShowcaseSection, isShowcasePlaced, showcaseSections } from "../../app/admin/contentShowcaseSections";
import type { ContentEntry } from "../../app/admin/types";

afterEach(() => vi.unstubAllGlobals());

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("published content status movement", () => {
  test("uses one contextual movement action in each Published group", () => {
    expect(statusMoveAction("record")).toBe("onscreen");
    expect(statusMoveAction("live")).toBe("publish");
    expect(statusMoveAction("pending_approval")).toBeNull();
    expect(statusMoveAction("non_searchable")).toBeNull();
  });

  test("enforces the permission required by each movement", () => {
    expect(canUseStatusMove("onscreen", false, true)).toBe(true);
    expect(canUseStatusMove("onscreen", true, false)).toBe(false);
    expect(canUseStatusMove("publish", true, false)).toBe(true);
    expect(canUseStatusMove("publish", false, true)).toBe(false);
    expect(canUseStatusMove(null, true, true)).toBe(false);
  });

  test("groups showcase-managed Published rows by their public sections", () => {
    const component = source("../../app/admin/components/ContentPlacementActions.tsx");
    const insights = source("../../app/admin/components/InsightsManagerPanel.tsx");
    const library = source("../../app/admin/components/ContentManagerPanel.tsx");

    expect(component).toContain("!showcaseManaged && canManagePlacement ? <>");
    expect(showcaseSections.publication.map((section) => section.label)).toEqual(["Current Research", "Latest Research"]);
    expect(showcaseSections.publication.map((section) => section.capacity)).toEqual([4, 4]);
    expect(showcaseSections.insight.map((section) => section.label)).toEqual(["Featured"]);
    expect(showcaseSections.insight.map((section) => section.capacity)).toEqual([2]);
    expect(insights).toContain("insightShowcaseGroups.map");
    expect(insights).toContain("<strong>Explore</strong>");
    expect(insights).toContain("<strong>GNSRL Newsroom</strong>");
    expect(insights).toContain("<strong>Market Watch</strong>");
    expect(library).toContain("publicationShowcaseGroups.map");
    expect(library).toContain("<strong>Search List</strong>");
    expect(library).toContain("Search List has no Admin limit; its first eight appear initially on the public page");
  });

  test("uses placement surfaces as the authoritative grouping and preserves section order", () => {
    const entries = [
      { id: 9, showcase_surface: "library.current", showcase_position: 2 },
      { id: 4, showcase_surface: "library.latest", showcase_position: 1 },
      { id: 2, showcase_surface: "library.current", showcase_position: 1 },
      { id: 7, showcase_surface: "", showcase_position: undefined },
    ] as ContentEntry[];

    expect(entriesInShowcaseSection(entries, showcaseSections.publication[0]).map((entry) => entry.id)).toEqual([2, 9]);
    expect(isShowcasePlaced(entries[0])).toBe(true);
    expect(isShowcasePlaced(entries[3])).toBe(false);
  });

  test("sends OnScreen and Search List transitions to the shared placement API", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 12 }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    await changeContentPlacement(12, "onscreen", "admin-token");
    await changeContentPlacement(12, "publish", "admin-token");

    expect(fetchMock).toHaveBeenNthCalledWith(1, "/api/admin/content/12/placement", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ action: "onscreen" }),
    }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, "/api/admin/content/12/placement", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ action: "publish" }),
    }));
  });
});
