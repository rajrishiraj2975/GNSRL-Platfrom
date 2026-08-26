"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { createAdminResource, getAdminResource } from "../api";
import type { PasswordResetRequest, UserChangeRequest } from "../types";

type Props = { token: string; onChanged: () => void };
type ApprovalTab = "awaiting_approval" | "approved" | "rejected" | "all";
type ApprovalRow = { key: string; id: number; source: "reset" | "account"; user: string; type: string; value: string; status: string; requested: string; reviewed: string };

const titleCase = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export const PasswordResetsPanel = ({ token, onChanged }: Props) => {
  const [activeTab, setActiveTab] = useState<ApprovalTab>("awaiting_approval");
  const [rows, setRows] = useState<ApprovalRow[]>([]);
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    try {
      const [resets, changes] = await Promise.all([
        getAdminResource<PasswordResetRequest[]>("/admin/password-resets", token).catch(() => [] as PasswordResetRequest[]),
        getAdminResource<UserChangeRequest[]>("/admin/account-approvals", token).catch(() => [] as UserChangeRequest[]),
      ]);
      setRows([
        ...changes.map((item) => ({ key: `account-${item.id}`, id: item.id, source: "account" as const, user: item.full_name || item.username, type: item.change_type.replaceAll("_", " "), value: item.proposed_value, status: item.status, requested: item.requested_at, reviewed: item.reviewed_at || "" })),
        ...resets.map((item) => ({ key: `reset-${item.id}`, id: item.id, source: "reset" as const, user: item.username, type: "forgot password reset", value: "••••••••", status: item.status, requested: item.requested_at, reviewed: item.reviewed_at || "" })),
      ]);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to load approvals"); }
  }, [token]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  const visible = rows.filter((row) => activeTab === "all" || row.status === activeTab);
  const review = async (row: ApprovalRow, decision: "approve" | "reject") => {
    try {
      const path = row.source === "account" ? `/admin/account-approvals/${row.id}/${decision}` : `/admin/password-resets/${row.id}/${decision}`;
      await createAdminResource(path, token); setMessage(decision === "approve" ? "Change approved and activated." : "Change rejected."); await load(); onChanged();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to review this change"); }
  };
  return (
    <section className="adminPanel">
      <div className="adminPanelHeading"><div><span>ACCESS APPROVALS</span><h1>Account Change Approvals</h1></div><p>Review ordinary Admin display-name and password changes. Super Admin changes use Protected Access.</p></div>
      <div className="adminSubTabs">{(["awaiting_approval", "approved", "rejected", "all"] as ApprovalTab[]).map((tab) => <button className={activeTab === tab ? "active" : ""} key={tab} onClick={() => setActiveTab(tab)} type="button">{tab === "awaiting_approval" ? "Pending" : tab === "all" ? "All" : titleCase(tab)}</button>)}</div>
      <div className="adminDataTable accessApprovalTable"><div className="adminDataHeader"><span>User</span><span>Change</span><span>Proposed Value</span><span>Requested</span><span>Status</span><span>Actions</span></div>{visible.map((row) => <article key={row.key}><strong>{row.user}</strong><span>{titleCase(row.type)}</span><span>{row.value || "—"}</span><time>{new Date(row.requested).toLocaleString()}</time><i>{titleCase(row.status)}</i><div className="adminRowActions">{row.status === "awaiting_approval" ? <><button aria-label="Approve request" title="Approve" onClick={() => void review(row, "approve")} type="button"><Check /></button><button aria-label="Reject request" className="dangerIconButton" title="Reject" onClick={() => void review(row, "reject")} type="button"><X /></button></> : <time>{row.reviewed ? new Date(row.reviewed).toLocaleDateString() : "—"}</time>}</div></article>)}</div>
      {!visible.length ? <p className="adminEmpty">No requests in this view.</p> : null}{message ? <div className="adminNotice">{message}</div> : null}
    </section>
  );
};
