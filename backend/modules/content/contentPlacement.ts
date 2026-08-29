export const LIBRARY_SHOWCASE_CAPACITY = 4;
export const LIBRARY_SHOWCASE_VISIBLE_LIMIT = LIBRARY_SHOWCASE_CAPACITY;
export const FEATURED_INSIGHT_SHOWCASE_LIMIT = 2;
export const COMPLETE_SEARCH_INITIAL_LIMIT = 8;

export const libraryShowcaseSections = ["current_research", "latest_research"] as const;
export const insightShowcaseSections = ["featured"] as const;

export type ContentPlacementKind = "library" | "insight";
export type LibraryShowcaseSection = (typeof libraryShowcaseSections)[number];
export type InsightShowcaseSection = (typeof insightShowcaseSections)[number];
export type ContentShowcaseSection = LibraryShowcaseSection | InsightShowcaseSection;
export type PlacementDirection = "earlier" | "later";

export interface ContentPlacementItem {
  readonly id: number;
  readonly kind: ContentPlacementKind;
  readonly isPublished: boolean;
  readonly isSearchable: boolean;
  readonly showcaseSection: ContentShowcaseSection | null;
  readonly position: number | null;
  readonly contentType?: string;
  readonly interviewFormat?: string;
  readonly publishedAt?: string;
}

export interface PlaceContentRequest {
  readonly itemId: number;
  readonly targetSection: ContentShowcaseSection;
  readonly targetIndex?: number;
  readonly replaceItemId?: number;
}

export interface ContentPlacementChange {
  readonly id: number;
  readonly showcaseSection: ContentShowcaseSection | null;
  readonly position: number | null;
}

export class ContentPlacementError extends Error {
  constructor(
    readonly status: 404 | 409 | 422,
    readonly code: string,
    message: string,
    readonly details: Readonly<Record<string, unknown>> = {},
  ) {
    super(message);
    this.name = "ContentPlacementError";
  }
}

const librarySectionSet = new Set<ContentShowcaseSection>(libraryShowcaseSections);
const contentSectionSet = new Set<ContentShowcaseSection>([
  ...libraryShowcaseSections,
  ...insightShowcaseSections,
]);

export const showcaseSectionCapacity = (section: ContentShowcaseSection) => (
  librarySectionSet.has(section) ? LIBRARY_SHOWCASE_CAPACITY : FEATURED_INSIGHT_SHOWCASE_LIMIT
);

const sectionCapacityMessage = (section: ContentShowcaseSection) => librarySectionSet.has(section)
  ? `This Library section can contain no more than ${showcaseSectionCapacity(section)} documents`
  : `Featured Insights can contain no more than ${showcaseSectionCapacity(section)} records`;

export const isContentShowcaseSection = (value: unknown): value is ContentShowcaseSection => (
  typeof value === "string" && contentSectionSet.has(value as ContentShowcaseSection)
);

export const parseContentShowcaseSection = (value: unknown): ContentShowcaseSection => {
  if (isContentShowcaseSection(value)) return value;
  throw new ContentPlacementError(422, "INVALID_SECTION", "Choose a valid public showcase section");
};

const kindForSection = (section: ContentShowcaseSection): ContentPlacementKind => (
  librarySectionSet.has(section) ? "library" : "insight"
);

const orderedInSection = (
  items: readonly ContentPlacementItem[],
  section: ContentShowcaseSection,
) => items
  .filter((item) => item.showcaseSection === section)
  .sort((left, right) => Number(left.position) - Number(right.position) || left.id - right.id);

const findItem = (items: readonly ContentPlacementItem[], itemId: number) => {
  const item = items.find((candidate) => candidate.id === itemId);
  if (!item) {
    throw new ContentPlacementError(404, "CONTENT_NOT_FOUND", "Content record not found", { itemId });
  }
  return item;
};

const assertPlaceable = (item: ContentPlacementItem, section: ContentShowcaseSection) => {
  if (item.kind !== kindForSection(section)) {
    throw new ContentPlacementError(422, "SECTION_KIND_MISMATCH", "This content cannot be placed in the selected section");
  }
  if (!item.isPublished || !item.isSearchable) {
    throw new ContentPlacementError(409, "CONTENT_NOT_PUBLIC", "Only published, searchable content can occupy a public position");
  }
};

const assertIndex = (index: number, maximum: number) => {
  if (!Number.isInteger(index) || index < 0 || index > maximum) {
    throw new ContentPlacementError(422, "INVALID_TARGET_INDEX", "The requested placement position is invalid");
  }
};

const assignSectionOrder = (
  items: readonly ContentPlacementItem[],
  section: ContentShowcaseSection,
  orderedIds: readonly number[],
): ContentPlacementItem[] => {
  const positions = new Map(orderedIds.map((id, index) => [id, index + 1]));
  return items.map((item) => {
    const position = positions.get(item.id);
    if (position !== undefined) return { ...item, showcaseSection: section, position };
    if (item.showcaseSection === section) return { ...item, showcaseSection: null, position: null };
    return { ...item };
  });
};

const clearItemPlacement = (items: readonly ContentPlacementItem[], itemId: number) => items.map((item) => (
  item.id === itemId ? { ...item, showcaseSection: null, position: null } : { ...item }
));

export const assertContentPlacementIntegrity = (items: readonly ContentPlacementItem[]) => {
  const ids = new Set<number>();
  for (const item of items) {
    if (!Number.isInteger(item.id) || item.id < 1) {
      throw new ContentPlacementError(422, "INVALID_CONTENT_ID", "Content IDs must be positive integers");
    }
    if (ids.has(item.id)) {
      throw new ContentPlacementError(409, "DUPLICATE_CONTENT_ID", "A content record occurs more than once on the placement board", { itemId: item.id });
    }
    ids.add(item.id);
    if (item.showcaseSection === null) {
      if (item.position !== null) {
        throw new ContentPlacementError(409, "ORPHANED_POSITION", "Unplaced content cannot retain a showcase position", { itemId: item.id });
      }
      continue;
    }
    if (!isContentShowcaseSection(item.showcaseSection)) {
      throw new ContentPlacementError(409, "INVALID_SECTION", "A content record has an unknown showcase section", { itemId: item.id });
    }
    if (item.kind !== kindForSection(item.showcaseSection)) {
      throw new ContentPlacementError(409, "SECTION_KIND_MISMATCH", "A content record is stored in an incompatible showcase section", { itemId: item.id });
    }
    assertPlaceable(item, item.showcaseSection);
    if (!Number.isInteger(item.position) || Number(item.position) < 1) {
      throw new ContentPlacementError(409, "INVALID_POSITION", "Showcase positions must be positive integers", { itemId: item.id });
    }
  }

  for (const section of [...libraryShowcaseSections, ...insightShowcaseSections]) {
    const sectionItems = orderedInSection(items, section);
    const positions = sectionItems.map((item) => Number(item.position));
    if (new Set(positions).size !== positions.length) {
      throw new ContentPlacementError(409, "DUPLICATE_POSITION", "A showcase section contains duplicate positions", { section });
    }
    if (positions.some((position, index) => position !== index + 1)) {
      throw new ContentPlacementError(409, "NON_CONTIGUOUS_POSITIONS", "Showcase positions must be contiguous", { section });
    }
    if (sectionItems.length > showcaseSectionCapacity(section)) {
      throw new ContentPlacementError(409, "SECTION_OVER_CAPACITY", sectionCapacityMessage(section), { section });
    }
  }
};

export const placeContent = (
  items: readonly ContentPlacementItem[],
  request: PlaceContentRequest,
): ContentPlacementItem[] => {
  assertContentPlacementIntegrity(items);
  parseContentShowcaseSection(request.targetSection);
  const item = findItem(items, request.itemId);
  assertPlaceable(item, request.targetSection);

  if (item.showcaseSection === request.targetSection) {
    if (request.targetIndex === undefined) return items.map((candidate) => ({ ...candidate }));
    const targetIds = orderedInSection(items, request.targetSection)
      .map((candidate) => candidate.id)
      .filter((id) => id !== item.id);
    assertIndex(request.targetIndex, targetIds.length);
    targetIds.splice(request.targetIndex, 0, item.id);
    const reordered = assignSectionOrder(items, request.targetSection, targetIds);
    assertContentPlacementIntegrity(reordered);
    return reordered;
  }

  let working = clearItemPlacement(items, item.id);
  if (item.showcaseSection) {
    const sourceIds = orderedInSection(items, item.showcaseSection)
      .map((candidate) => candidate.id)
      .filter((id) => id !== item.id);
    working = assignSectionOrder(working, item.showcaseSection, sourceIds);
  }

  let targetIds = orderedInSection(working, request.targetSection).map((candidate) => candidate.id);
  let replacementIndex: number | undefined;
  if (targetIds.length >= showcaseSectionCapacity(request.targetSection)) {
    if (request.replaceItemId === undefined) {
      throw new ContentPlacementError(
        409,
        "REPLACEMENT_REQUIRED",
        "Section full: select an item to replace or cancel",
        {
          section: request.targetSection,
          capacity: showcaseSectionCapacity(request.targetSection),
          replaceableItemIds: targetIds,
        },
      );
    }
    replacementIndex = targetIds.indexOf(request.replaceItemId);
    if (replacementIndex < 0) {
      throw new ContentPlacementError(422, "INVALID_REPLACEMENT", "Select a record that currently occupies the target section");
    }
    working = clearItemPlacement(working, request.replaceItemId);
    targetIds = targetIds.filter((id) => id !== request.replaceItemId);
  } else if (request.replaceItemId !== undefined) {
    throw new ContentPlacementError(422, "UNNECESSARY_REPLACEMENT", "A replacement can be selected only when the target section is full");
  }

  const targetIndex = request.targetIndex ?? replacementIndex ?? targetIds.length;
  assertIndex(targetIndex, targetIds.length);
  targetIds.splice(targetIndex, 0, item.id);
  working = assignSectionOrder(working, request.targetSection, targetIds);
  assertContentPlacementIntegrity(working);
  return working;
};

export const removeContentPlacement = (
  items: readonly ContentPlacementItem[],
  itemId: number,
): ContentPlacementItem[] => {
  assertContentPlacementIntegrity(items);
  const item = findItem(items, itemId);
  if (!item.showcaseSection) return items.map((candidate) => ({ ...candidate }));
  const remainingIds = orderedInSection(items, item.showcaseSection)
    .map((candidate) => candidate.id)
    .filter((id) => id !== itemId);
  const cleared = clearItemPlacement(items, itemId);
  const result = assignSectionOrder(cleared, item.showcaseSection, remainingIds);
  assertContentPlacementIntegrity(result);
  return result;
};

const requestedOrder = (value: unknown) => {
  if (!Array.isArray(value)) {
    throw new ContentPlacementError(422, "ORDER_REQUIRED", "An ordered content list is required");
  }
  const ids = value.map(Number);
  if (ids.some((id) => !Number.isInteger(id) || id < 1) || new Set(ids).size !== ids.length) {
    throw new ContentPlacementError(422, "INVALID_ORDER", "The ordered content list contains an invalid or duplicate record");
  }
  return ids;
};

export const reorderContentSection = (
  items: readonly ContentPlacementItem[],
  section: ContentShowcaseSection,
  orderedIds: unknown,
): ContentPlacementItem[] => {
  assertContentPlacementIntegrity(items);
  parseContentShowcaseSection(section);
  const requested = requestedOrder(orderedIds);
  const current = orderedInSection(items, section).map((item) => item.id);
  const requestedSet = [...requested].sort((left, right) => left - right);
  const currentSet = [...current].sort((left, right) => left - right);
  if (requestedSet.length !== currentSet.length || requestedSet.some((id, index) => id !== currentSet[index])) {
    throw new ContentPlacementError(409, "STALE_ORDER", "The placement list changed. Refresh it before reordering.");
  }
  const result = assignSectionOrder(items, section, requested);
  assertContentPlacementIntegrity(result);
  return result;
};

export const moveContentWithinSection = (
  items: readonly ContentPlacementItem[],
  itemId: number,
  direction: PlacementDirection,
): ContentPlacementItem[] => {
  assertContentPlacementIntegrity(items);
  if (direction !== "earlier" && direction !== "later") {
    throw new ContentPlacementError(422, "INVALID_DIRECTION", "Choose an earlier or later movement");
  }
  const item = findItem(items, itemId);
  if (!item.showcaseSection) {
    throw new ContentPlacementError(409, "CONTENT_NOT_PLACED", "Only placed content can be reordered");
  }
  const ids = orderedInSection(items, item.showcaseSection).map((candidate) => candidate.id);
  const currentIndex = ids.indexOf(itemId);
  const targetIndex = currentIndex + (direction === "earlier" ? -1 : 1);
  if (targetIndex < 0 || targetIndex >= ids.length) return items.map((candidate) => ({ ...candidate }));
  [ids[currentIndex], ids[targetIndex]] = [ids[targetIndex], ids[currentIndex]];
  return reorderContentSection(items, item.showcaseSection, ids);
};

const searchableNewestFirst = (items: readonly ContentPlacementItem[], kind: ContentPlacementKind) => items
  .filter((item) => item.kind === kind && item.isPublished && item.isSearchable)
  .sort((left, right) => (right.publishedAt ?? "").localeCompare(left.publishedAt ?? "") || right.id - left.id);

const showcaseProjection = (
  items: readonly ContentPlacementItem[],
  section: ContentShowcaseSection,
  visibleLimit: number,
) => {
  const all = orderedInSection(items, section);
  return { all, visible: all.slice(0, visibleLimit), total: all.length, hasMore: all.length > visibleLimit } as const;
};

export const projectLibraryPlacement = (items: readonly ContentPlacementItem[]) => {
  assertContentPlacementIntegrity(items);
  const allSearchable = searchableNewestFirst(items, "library");
  return {
    currentResearch: showcaseProjection(items, "current_research", LIBRARY_SHOWCASE_VISIBLE_LIMIT),
    latestResearch: showcaseProjection(items, "latest_research", LIBRARY_SHOWCASE_VISIBLE_LIMIT),
    completeSearch: {
      initial: allSearchable.slice(0, COMPLETE_SEARCH_INITIAL_LIMIT),
      all: allSearchable,
      total: allSearchable.length,
    },
  } as const;
};

export const projectInsightPlacement = (items: readonly ContentPlacementItem[]) => {
  assertContentPlacementIntegrity(items);
  const allSearchable = searchableNewestFirst(items, "insight");
  return {
    featured: showcaseProjection(items, "featured", FEATURED_INSIGHT_SHOWCASE_LIMIT),
    exploreAll: {
      initial: allSearchable.slice(0, COMPLETE_SEARCH_INITIAL_LIMIT),
      all: allSearchable,
      total: allSearchable.length,
    },
  } as const;
};

export const contentPlacementChanges = (
  before: readonly ContentPlacementItem[],
  after: readonly ContentPlacementItem[],
): ContentPlacementChange[] => {
  assertContentPlacementIntegrity(before);
  assertContentPlacementIntegrity(after);
  const beforeIds = before.map((item) => item.id).sort((left, right) => left - right);
  const afterIds = after.map((item) => item.id).sort((left, right) => left - right);
  if (beforeIds.length !== afterIds.length || beforeIds.some((id, index) => id !== afterIds[index])) {
    throw new ContentPlacementError(
      409,
      "PLACEMENT_CHANGE_SET_MISMATCH",
      "Placement changes must preserve the complete content record set",
    );
  }
  const beforeById = new Map(before.map((item) => [item.id, item]));
  return after
    .filter((item) => {
      const previous = beforeById.get(item.id);
      return !previous
        || previous.showcaseSection !== item.showcaseSection
        || previous.position !== item.position;
    })
    .map(({ id, showcaseSection, position }) => ({ id, showcaseSection, position }))
    .sort((left, right) => left.id - right.id);
};
