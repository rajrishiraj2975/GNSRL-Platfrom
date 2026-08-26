"use client";

import { useState } from "react";
import { CheckCircle2, Undo2 } from "lucide-react";
import { approveContent, returnContent } from "../api";
import type { ContentEntry } from "../types";

type Props = {
  entry: ContentEntry;
  token: string;
  onComplete: (entry: ContentEntry, message: string) => void;
  onError: (message: string) => void;
};

export const ContentApprovalActions = ({ entry, token, onComplete, onError }: Props) => {
  const [busy, setBusy] = useState(false);

  const approve = async () => {
    try {
      setBusy(true);
      const updated = await approveContent(entry.id, token);
      onComplete(updated, `“${entry.header}” approved and added to the searchable Published list.`);
    } catch (error) {
      onError(error instanceof Error ? error.message : "Approval could not be completed");
    } finally {
      setBusy(false);
    }
  };

  const sendBack = async () => {
    const comment = window.prompt("What must be corrected before approval?")?.trim();
    if (!comment) return;
    try {
      setBusy(true);
      const updated = await returnContent(entry.id, comment, token);
      onComplete(updated, `“${entry.header}” returned for correction.`);
    } catch (error) {
      onError(error instanceof Error ? error.message : "The record could not be returned");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="contentApprovalActions">
      <button className="approvalActionButton" disabled={busy} onClick={() => void approve()} type="button"><CheckCircle2 />Approve</button>
      <button className="returnActionButton" disabled={busy} onClick={() => void sendBack()} type="button"><Undo2 />Return</button>
    </div>
  );
};
