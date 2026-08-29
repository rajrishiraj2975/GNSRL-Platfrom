import type { InStatement } from "@libsql/client/web";
import {
  showcaseSectionCapacity,
  type ContentPlacementItem,
  type ContentShowcaseSection,
} from "../modules/content/contentPlacement";
import { rows } from "./database";

export type ManagedContentKind = "publication" | "insight";

export const surfaceBySection: Record<ContentShowcaseSection, string> = {
  current_research: "library.current",
  latest_research: "library.latest",
  featured: "insights.featured",
};

export const sectionBySurface = Object.fromEntries(
  Object.entries(surfaceBySection).map(([section, surface]) => [surface, section]),
) as Record<string, ContentShowcaseSection>;

const placementSurfaces: Record<ManagedContentKind, readonly string[]> = {
  publication: [surfaceBySection.current_research, surfaceBySection.latest_research],
  insight: [surfaceBySection.featured],
};

/**
 * Older deployments could retain gaps or more records than a section now permits.
 * Keep the Admin board operable while the numbered migration repairs persisted data.
 */
export const normalizePlacementBoard = (
  items: readonly ContentPlacementItem[],
): ContentPlacementItem[] => {
  const next = items.map((item) => ({ ...item }));
  const sections = [...new Set(next.flatMap((item) => item.showcaseSection ? [item.showcaseSection] : []))];
  for (const section of sections) {
    const ordered = next
      .filter((item) => item.showcaseSection === section)
      .sort((left, right) => Number(left.position) - Number(right.position) || left.id - right.id);
    ordered.forEach((item, index) => {
      if (index >= showcaseSectionCapacity(section)) {
        item.showcaseSection = null;
        item.position = null;
      } else {
        item.position = index + 1;
      }
    });
  }
  return next;
};

export const loadPlacementBoard = async (kind: ManagedContentKind): Promise<ContentPlacementItem[]> => {
  const records = await rows(
    `SELECT entries.*, placements.surface AS showcase_surface, placements.position AS showcase_position
     FROM content_entries AS entries
     LEFT JOIN content_placements AS placements ON placements.content_id = entries.id
     WHERE entries.kind = ? AND entries.workflow_status IN ('live', 'record')
       AND entries.is_published = 1 AND entries.is_searchable = 1
     ORDER BY entries.id`,
    [kind],
  );
  return normalizePlacementBoard(records.map((record) => {
    const storedSurface = String(record.showcase_surface ?? "");
    const showcaseSection = placementSurfaces[kind].includes(storedSurface)
      ? sectionBySurface[storedSurface] ?? null
      : null;
    return {
      id: Number(record.id),
      kind: kind === "publication" ? "library" : "insight",
      isPublished: Boolean(Number(record.is_published)),
      isSearchable: Boolean(Number(record.is_searchable)),
      showcaseSection,
      position: showcaseSection && record.showcase_position !== null && record.showcase_position !== undefined
        ? Number(record.showcase_position)
        : null,
      contentType: String(record.content_type ?? ""),
      interviewFormat: String(record.interview_format ?? ""),
      publishedAt: String(record.published_at || record.created_at || ""),
    } satisfies ContentPlacementItem;
  }));
};

export const placementStatements = (
  kind: ManagedContentKind,
  after: readonly ContentPlacementItem[],
  actorId: number,
): InStatement[] => {
  const surfaces = placementSurfaces[kind];
  const reset = {
    sql: `DELETE FROM content_placements
      WHERE surface IN (${surfaces.map(() => "?").join(", ")})
        OR content_id IN (SELECT id FROM content_entries WHERE kind = ?)`,
    args: [...surfaces, kind],
  };
  const inserts = after.filter((item) => item.showcaseSection && item.position).map((item) => ({
    sql: `INSERT INTO content_placements(content_id, surface, position, created_by)
      VALUES (?, ?, ?, ?)`,
    args: [item.id, surfaceBySection[item.showcaseSection!], item.position!, actorId],
  }));
  return [reset, ...inserts];
};
