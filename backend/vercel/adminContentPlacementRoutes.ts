import {
  ContentPlacementError,
  moveContentWithinSection,
  parseContentShowcaseSection,
  placeContent,
  removeContentPlacement,
  reorderContentSection,
} from "../modules/content/contentPlacement";
import { firstRow } from "./database";
import { loadPlacementBoard, placementStatements, type ManagedContentKind } from "./contentPlacementStore";
import { ApiError, integerValue, json, readJson, requiredString } from "./http";
import { authorize, requirePermission, type AuthorizedUser } from "./security";
import { executeAuditedMutation } from "./transactionalEvents";
import type { PermissionCode } from "@gnsrl/access-control";

const placementPermissions: Record<ManagedContentKind, Record<"view" | "manage_placement", PermissionCode>> = {
  publication: { view: "content.library.view", manage_placement: "content.library.manage_placement" },
  insight: { view: "content.insight.view", manage_placement: "content.insight.manage_placement" },
};

const requirePlacementPermission = (user: AuthorizedUser, kind: ManagedContentKind, action: "view" | "manage_placement") =>
  requirePermission(user, placementPermissions[kind][action]);

const placementKind = (value: string | null): ManagedContentKind => {
  if (value === "publication" || value === "insight") return value;
  throw new ApiError(422, "Placement kind must be publication or insight");
};

const translate = <Value>(operation: () => Value): Value => {
  try { return operation(); }
  catch (error) {
    if (error instanceof ContentPlacementError) throw new ApiError(error.status, error.message);
    throw error;
  }
};

const itemKind = async (id: number) => {
  const item = await firstRow("SELECT kind FROM content_entries WHERE id = ?", [id]);
  if (!item || !["publication", "insight"].includes(String(item.kind))) throw new ApiError(404, "Managed content record not found");
  return String(item.kind) as ManagedContentKind;
};

const boardView = async (kind: ManagedContentKind) => ({
  kind,
  items: await loadPlacementBoard(kind),
});

export const handleAdminContentPlacementRoutes = async (request: Request, path: string) => {
  if (request.method === "GET" && path === "admin/content-placements") {
    const kind = placementKind(new URL(request.url).searchParams.get("kind"));
    const user = await authorize(request); requirePlacementPermission(user, kind, "view");
    return json(await boardView(kind));
  }

  const itemMatch = path.match(/^admin\/content-placements\/(\d+)$/);
  if (request.method === "POST" && itemMatch) {
    const id = Number(itemMatch[1]); const kind = await itemKind(id);
    const user = await authorize(request); requirePlacementPermission(user, kind, "manage_placement");
    const body = await readJson(request); const before = await loadPlacementBoard(kind);
    const section = translate(() => parseContentShowcaseSection(body.section));
    const after = translate(() => placeContent(before, {
      itemId: id,
      targetSection: section,
      targetIndex: body.target_index === undefined ? undefined : integerValue(body.target_index, "Position", 0, 100),
      replaceItemId: body.replace_item_id === undefined ? undefined : integerValue(body.replace_item_id, "Replacement", 1, Number.MAX_SAFE_INTEGER),
    }));
    await executeAuditedMutation({
      statements: placementStatements(before, after, user.id), user, request,
      audit: { action: "Changed placement", area: kind === "publication" ? "Library" : "Insights", summary: `${user.full_name || user.username} placed content #${id} in ${section.replaceAll("_", " ")}.`, method: "POST", path, targetId: String(id) },
    });
    return json(await boardView(kind));
  }

  if (request.method === "DELETE" && itemMatch) {
    const id = Number(itemMatch[1]); const kind = await itemKind(id);
    const user = await authorize(request); requirePlacementPermission(user, kind, "manage_placement");
    const before = await loadPlacementBoard(kind);
    const after = translate(() => removeContentPlacement(before, id));
    await executeAuditedMutation({
      statements: placementStatements(before, after, user.id), user, request,
      audit: { action: "Removed placement", area: kind === "publication" ? "Library" : "Insights", summary: `${user.full_name || user.username} returned content #${id} to the Search List.`, method: "DELETE", path, targetId: String(id) },
    });
    return json(await boardView(kind));
  }

  if (request.method === "PUT" && path === "admin/content-placements/reorder") {
    const body = await readJson(request); const kind = placementKind(String(body.kind));
    const user = await authorize(request); requirePlacementPermission(user, kind, "manage_placement");
    const section = translate(() => parseContentShowcaseSection(body.section));
    const before = await loadPlacementBoard(kind);
    const after = translate(() => reorderContentSection(before, section, body.content_ids));
    await executeAuditedMutation({
      statements: placementStatements(before, after, user.id), user, request,
      audit: { action: "Reordered placement", area: kind === "publication" ? "Library" : "Insights", summary: `${user.full_name || user.username} reordered ${section.replaceAll("_", " ")}.`, method: "PUT", path },
    });
    return json(await boardView(kind));
  }

  const moveMatch = path.match(/^admin\/content-placements\/(\d+)\/(earlier|later)$/);
  if (request.method === "POST" && moveMatch) {
    const id = Number(moveMatch[1]); const kind = await itemKind(id);
    const user = await authorize(request); requirePlacementPermission(user, kind, "manage_placement");
    const before = await loadPlacementBoard(kind);
    const after = translate(() => moveContentWithinSection(before, id, moveMatch[2] as "earlier" | "later"));
    await executeAuditedMutation({
      statements: placementStatements(before, after, user.id), user, request,
      audit: { action: "Reordered placement", area: kind === "publication" ? "Library" : "Insights", summary: `${user.full_name || user.username} moved content #${id} ${moveMatch[2]}.`, method: "POST", path, targetId: String(id) },
    });
    return json(await boardView(kind));
  }

  if (path.startsWith("admin/content-placements") && !["GET", "POST", "PUT", "DELETE"].includes(request.method)) {
    throw new ApiError(405, requiredString(request.method, "Method", 3, 10));
  }
  return undefined;
};
