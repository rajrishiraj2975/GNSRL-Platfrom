import type { ContentEntry } from "./types";

export type ManagedShowcaseKind = "publication" | "insight";

export type ShowcaseSectionOption = {
  value: string;
  label: string;
  surface: NonNullable<ContentEntry["showcase_surface"]>;
  capacity: number | null;
  visibleLimit: number;
};

export const showcaseSections: Record<ManagedShowcaseKind, readonly ShowcaseSectionOption[]> = {
  publication: [
    { value: "current_research", label: "Current Research", surface: "library.current", capacity: null, visibleLimit: 4 },
    { value: "latest_research", label: "Latest Research", surface: "library.latest", capacity: null, visibleLimit: 4 },
  ],
  insight: [
    { value: "featured", label: "Featured", surface: "insights.featured", capacity: 2, visibleLimit: 2 },
  ],
};

export const entriesInShowcaseSection = (
  entries: readonly ContentEntry[],
  section: ShowcaseSectionOption,
) => entries
  .filter((entry) => entry.showcase_surface === section.surface)
  .sort((left, right) => Number(left.showcase_position) - Number(right.showcase_position) || left.id - right.id);

export const isShowcasePlaced = (entry: ContentEntry) => Boolean(entry.showcase_surface);
