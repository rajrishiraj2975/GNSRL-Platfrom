"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, X } from "lucide-react";
import { type DragEvent, type KeyboardEvent, useMemo, useState } from "react";
import {
  moveContentInShowcase,
  placeContentInShowcase,
  removeContentFromShowcase,
  reorderContentShowcase,
} from "../api";
import { showcaseSections } from "../contentShowcaseSections";
import type { ContentEntry } from "../types";

type Props = {
  entry: ContentEntry;
  entries: ContentEntry[];
  token: string;
  onChanged: () => void;
  onError: (message: string) => void;
};

const showcaseDragType = "application/x-gnsrl-showcase-order";

export const orderedIdsAfterShowcaseDrop = (
  orderedIds: readonly number[],
  draggedId: number,
  targetId: number,
  placeAfter: boolean,
) => {
  if (draggedId === targetId || !orderedIds.includes(draggedId) || !orderedIds.includes(targetId)) {
    return [...orderedIds];
  }
  const reordered = orderedIds.filter((id) => id !== draggedId);
  const targetIndex = reordered.indexOf(targetId);
  reordered.splice(targetIndex + (placeAfter ? 1 : 0), 0, draggedId);
  return reordered;
};

export const showcaseSelectionIntent = (section: string, hasPlacement: boolean) =>
  section ? "place" : hasPlacement ? "remove" : "none";

export const ShowcasePlacementActions = ({ entry, entries, token, onChanged, onError }: Props) => {
  const options = showcaseSections[entry.kind === "publication" ? "publication" : "insight"];
  const current = options.find((option) => option.surface === entry.showcase_surface);
  const [pendingSection, setPendingSection] = useState("");
  const [replacementId, setReplacementId] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dropTarget, setDropTarget] = useState(false);
  const ordered = useMemo(() => current ? entries
    .filter((item) => item.showcase_surface === current.surface)
    .sort((left, right) => Number(left.showcase_position) - Number(right.showcase_position)) : [], [current, entries]);
  const index = ordered.findIndex((item) => item.id === entry.id);
  const pending = options.find((option) => option.value === pendingSection);
  const occupants = pending ? entries.filter((item) => item.showcase_surface === pending.surface && item.id !== entry.id) : [];
  const replacementRequired = Boolean(pending?.capacity && occupants.length >= pending.capacity);

  const closeReplacement = () => {
    setPendingSection("");
    setReplacementId(0);
  };

  const run = async (operation: () => Promise<unknown>) => {
    setBusy(true);
    try { await operation(); setPendingSection(""); setReplacementId(0); onChanged(); }
    catch (error) { onError(error instanceof Error ? error.message : "Placement could not be changed"); }
    finally { setBusy(false); }
  };

  const choose = (section: string) => {
    setPendingSection(section); setReplacementId(0);
    const intent = showcaseSelectionIntent(section, Boolean(current));
    if (intent === "remove") {
      void run(() => removeContentFromShowcase(entry.id, token));
      return;
    }
    if (intent === "none") return;
    const choice = options.find((option) => option.value === section);
    const count = choice ? entries.filter((item) => item.showcase_surface === choice.surface && item.id !== entry.id).length : 0;
    if (choice && (!choice.capacity || count < choice.capacity)) {
      void run(() => placeContentInShowcase(entry.id, section, token));
    }
  };

  const startDrag = (event: DragEvent<HTMLElement>) => {
    if (!current || busy) { event.preventDefault(); return; }
    const serialized = JSON.stringify({ itemId: entry.id, section: current.value });
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(showcaseDragType, serialized);
    event.dataTransfer.setData("text/plain", serialized);
  };

  const dragOver = (event: DragEvent<HTMLDivElement>) => {
    const transferTypes = Array.from(event.dataTransfer.types);
    if (!current || busy || (!transferTypes.includes(showcaseDragType) && !transferTypes.includes("text/plain"))) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDropTarget(true);
  };

  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDropTarget(false);
    if (!current || busy) return;
    try {
      const serialized = event.dataTransfer.getData(showcaseDragType) || event.dataTransfer.getData("text/plain");
      const payload = JSON.parse(serialized) as { itemId?: unknown; section?: unknown };
      const draggedId = Number(payload.itemId);
      if (!Number.isInteger(draggedId) || payload.section !== current.value || draggedId === entry.id) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      const placeAfter = event.clientY >= bounds.top + bounds.height / 2;
      const existingIds = ordered.map((item) => item.id);
      const contentIds = orderedIdsAfterShowcaseDrop(existingIds, draggedId, entry.id, placeAfter);
      if (contentIds.every((id, position) => id === existingIds[position])) return;
      const kind = entry.kind === "publication" ? "publication" : "insight";
      void run(() => reorderContentShowcase(kind, current.value, contentIds, token));
    } catch {
      onError("The dragged placement could not be read. Please use the arrow buttons or try again.");
    }
  };

  const keyboardReorder = (event: KeyboardEvent<HTMLElement>) => {
    const direction = event.key === "ArrowUp" || event.key === "ArrowLeft"
      ? "earlier"
      : event.key === "ArrowDown" || event.key === "ArrowRight"
        ? "later"
        : undefined;
    if (!direction) return;
    event.preventDefault();
    if ((direction === "earlier" && index <= 0) || (direction === "later" && index === ordered.length - 1)) return;
    void run(() => moveContentInShowcase(entry.id, direction, token));
  };

  return <div
    className="showcasePlacementActions"
    onDragLeave={() => setDropTarget(false)}
    onDragOver={dragOver}
    onDrop={drop}
    style={dropTarget ? { borderRadius: 6, outline: "2px solid #ff9a12", outlineOffset: 2 } : undefined}
  >
    <select aria-label={`Public section for ${entry.header}`} disabled={busy} onChange={(event) => choose(event.target.value)} value={pendingSection || current?.value || ""}><option value="">Search List</option>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
    {replacementRequired ? <span
      aria-label="Section is full"
      className="showcaseReplacement"
      onKeyDown={(event) => {
        if (event.key === "Escape") closeReplacement();
      }}
      role="dialog"
    >
      <span className="showcaseReplacementHeader">
        <strong>Section is full</strong>
        <button aria-label="Close section replacement" className="showcaseReplacementClose" onClick={closeReplacement} title="Close" type="button"><X aria-hidden="true" /></button>
      </span>
      <select aria-label="Record to replace" onChange={(event) => setReplacementId(Number(event.target.value))} value={replacementId}><option value={0}>Choose record to replace…</option>{occupants.map((item) => <option value={item.id} key={item.id}>{item.header}</option>)}</select>
      <button className="showcaseReplacementApply" disabled={!replacementId || busy} onClick={() => void run(() => placeContentInShowcase(entry.id, pendingSection, token, replacementId))} type="button">Apply</button>
    </span> : null}
    {current ? <div className="showcaseInlineOrder"><button aria-label={`Move ${entry.header} earlier in ${current.label}`} disabled={busy || index <= 0} onClick={() => void run(() => moveContentInShowcase(entry.id, "earlier", token))} title="Move up" type="button"><ArrowUp /></button><span aria-label={`Position ${index + 1} of ${ordered.length} for ${entry.header}. Drag to reorder.`} className="showcaseDragHandle" draggable={!busy} onDragEnd={() => setDropTarget(false)} onDragStart={startDrag} onKeyDown={keyboardReorder} role="button" tabIndex={0} title="Drag to reorder"><ArrowUpDown aria-hidden="true" /><span>{index + 1}/{ordered.length}</span></span><button aria-label={`Move ${entry.header} later in ${current.label}`} disabled={busy || index < 0 || index === ordered.length - 1} onClick={() => void run(() => moveContentInShowcase(entry.id, "later", token))} title="Move down" type="button"><ArrowDown /></button></div> : null}
  </div>;
};
