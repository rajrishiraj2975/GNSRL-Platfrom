import type { InStatement } from "@libsql/client/web";
import {
  contentPlacementChanges,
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
  return records.map((record) => ({
    id: Number(record.id),
    kind: kind === "publication" ? "library" : "insight",
    isPublished: Boolean(Number(record.is_published)),
    isSearchable: Boolean(Number(record.is_searchable)),
    showcaseSection: sectionBySurface[String(record.showcase_surface ?? "")] ?? null,
    position: record.showcase_position === null || record.showcase_position === undefined
      ? null
      : Number(record.showcase_position),
    contentType: String(record.content_type ?? ""),
    interviewFormat: String(record.interview_format ?? ""),
    publishedAt: String(record.published_at || record.created_at || ""),
  }));
};

export const placementStatements = (
  before: readonly ContentPlacementItem[],
  after: readonly ContentPlacementItem[],
  actorId: number,
): InStatement[] => {
  const changes = contentPlacementChanges(before, after);
  const deletes = changes.map((change) => ({
    sql: "DELETE FROM content_placements WHERE content_id = ?",
    args: [change.id],
  }));
  const inserts = changes.filter((change) => change.showcaseSection && change.position).map((change) => ({
    sql: `INSERT INTO content_placements(content_id, surface, position, created_by)
      VALUES (?, ?, ?, ?)`,
    args: [change.id, surfaceBySection[change.showcaseSection!], change.position!, actorId],
  }));
  return [...deletes, ...inserts];
};
