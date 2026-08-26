"use client";

import { ArrowDown, ArrowUp, EyeOff, ListPlus, MonitorUp, RotateCcw } from "lucide-react";
import { changeContentPlacement } from "../api";
import type { ContentEntry, ContentWorkflowStatus } from "../types";

type PlacementAction = "onscreen" | "publish" | "unpublish" | "restore" | "move_earlier" | "move_later";

type ContentPlacementActionsProps = {
  canPublish: boolean;
  canManagePlacement?: boolean;
  entry: ContentEntry;
  token: string;
  onComplete: (entry: ContentEntry, notice: string) => void;
  onError: (message: string) => void;
  onScreenPosition?: { index: number; total: number };
  showcaseManaged?: boolean;
};

const statusOf = (entry: ContentEntry): ContentWorkflowStatus =>
  entry.workflow_status || (entry.is_published ? "live" : "draft");

export const statusMoveAction = (status: ContentWorkflowStatus) =>
  status === "record" ? "onscreen" : status === "live" ? "publish" : null;

export const canUseStatusMove = (
  action: ReturnType<typeof statusMoveAction>,
  canPublish: boolean,
  canManagePlacement: boolean,
) => action === "onscreen" ? canManagePlacement : action === "publish" ? canPublish : false;

const notices: Record<PlacementAction, string> = {
  onscreen: "moved to the OnScreen showcase.",
  publish: "published in the searchable list.",
  unpublish: "moved to Unpublished and removed from the public website.",
  restore: "restored to Unpublished.",
  move_earlier: "moved one position earlier in the OnScreen showcase.",
  move_later: "moved one position later in the OnScreen showcase.",
};

export const ContentPlacementActions = ({
  canPublish,
  canManagePlacement = canPublish,
  entry,
  token,
  onComplete,
  onError,
  onScreenPosition,
  showcaseManaged = false,
}: ContentPlacementActionsProps) => {
  const status = statusOf(entry);
  const statusMove = statusMoveAction(status);
  const canMoveStatus = canUseStatusMove(statusMove, canPublish, canManagePlacement);
  if (!canPublish && !canManagePlacement) return null;

  const move = async (action: PlacementAction) => {
    try {
      const updated = await changeContentPlacement(entry.id, action, token);
      onComplete(updated, `“${entry.header}” ${notices[action]}`);
    } catch (error) {
      onError(error instanceof Error ? error.message : "Publishing position could not be changed");
    }
  };

  return (
    <>
      {statusMove === "onscreen" && canMoveStatus && !showcaseManaged ? (
        <button aria-label={`Place ${entry.header} OnScreen`} onClick={() => void move("onscreen")} title="Place OnScreen" type="button">
          <MonitorUp />
        </button>
      ) : null}
      {statusMove === "publish" && !showcaseManaged ? (
        <>
          {!showcaseManaged && canManagePlacement ? <><button aria-label={`Move ${entry.header} earlier OnScreen`} disabled={!onScreenPosition || onScreenPosition.index === 0} onClick={() => void move("move_earlier")} title="Move earlier OnScreen" type="button"><ArrowUp /></button><button aria-label={`Move ${entry.header} later OnScreen`} disabled={!onScreenPosition || onScreenPosition.index === onScreenPosition.total - 1} onClick={() => void move("move_later")} title="Move later OnScreen" type="button"><ArrowDown /></button></> : null}
          {canMoveStatus ? <button aria-label={`Move ${entry.header} to Search List`} onClick={() => void move("publish")} title="Move to Search List" type="button"><ListPlus /></button> : null}
        </>
      ) : null}
      {(status === "live" || status === "record") && canPublish ? (
        <button aria-label={`Unpublish ${entry.header}`} onClick={() => void move("unpublish")} title="Unpublish" type="button">
          <EyeOff />
        </button>
      ) : null}
      {(status === "non_searchable" || status === "upcoming") && canPublish ? (
        <button aria-label={`Publish ${entry.header} to Search List`} onClick={() => void move("publish")} title="Publish to Search List" type="button">
          <ListPlus />
        </button>
      ) : null}
      {status === "deleted" && canPublish ? (
        <button aria-label={`Restore ${entry.header}`} onClick={() => void move("restore")} title="Restore to Unpublished" type="button">
          <RotateCcw />
        </button>
      ) : null}
    </>
  );
};
