"use client";

import { Eye, Pencil, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createAdminResource, getAdminResource, updateAdminResource } from "../api";
import type { MembershipFormSettings, MembershipRecord, MembershipRequest } from "../types";
import { MemberPlacementFields, type PublicVisibility } from "./MemberPlacementFields";

type MembershipRequestsPanelProps = { isSuperAdmin: boolean; token: string };
type RequestTab = "pending" | "under_review" | "approved" | "rejected" | "deleted";
const today = new Date().toISOString().slice(0, 10);
const tabs: Array<{ id: RequestTab; label: string }> = [
  { id: "pending", label: "New" }, { id: "under_review", label: "Review" },
  { id: "approved", label: "Approved" }, { id: "rejected", label: "Rejected" },
  { id: "deleted", label: "Deleted" },
];
const resetWorkspaceScroll = () => window.requestAnimationFrame(() => document.querySelector<HTMLElement>(".adminWorkspace")?.scrollTo({ top: 0 }));

export const MembershipRequestsPanel = ({ isSuperAdmin, token }: MembershipRequestsPanelProps) => {
  const [activeTab, setActiveTab] = useState<RequestTab>("pending");
  const [requests, setRequests] = useState<MembershipRequest[]>([]);
  const [form, setForm] = useState<MembershipFormSettings | null>(null);
  const [selected, setSelected] = useState<MembershipRequest | null>(null);
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState("");
  const [sectionReviews, setSectionReviews] = useState<Record<string, boolean>>({});
  const [startDate, setStartDate] = useState(today);
  const [tenureMonths, setTenureMonths] = useState(12);
  const [paymentStatus, setPaymentStatus] = useState("pending");
  const [paymentReference, setPaymentReference] = useState("");
  const [publicVisibility, setPublicVisibility] = useState<PublicVisibility>("none");
  const [replacementMemberId, setReplacementMemberId] = useState<number | null>(null);
  const [existingMembers, setExistingMembers] = useState<MembershipRecord[]>([]);
  const [message, setMessage] = useState("");

  const loadRequests = useCallback(async () => {
    try {
      const [items, membershipForm, currentMembers] = await Promise.all([
        getAdminResource<MembershipRequest[]>("/admin/membership-requests", token),
        getAdminResource<MembershipFormSettings>("/admin/membership-form", token),
        getAdminResource<MembershipRecord[]>("/admin/members?status=existing&sort_by=id&sort_order=asc", token),
      ]);
      setRequests(items); setForm(membershipForm); setExistingMembers(currentMembers);
      setSelected((current) => current ? items.find(({ id }) => id === current.id) ?? null : null);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Applications could not be loaded"); }
  }, [token]);

  // The asynchronous loader synchronizes this panel with the persisted admin API.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadRequests(); }, [loadRequests]);
  const visible = useMemo(() => requests.filter((item) => activeTab === "deleted" ? item.is_deleted : !item.is_deleted && item.status === activeTab), [activeTab, requests]);
  const aboutMembers = useMemo(() => existingMembers.filter((member) => member.show_on_about), [existingMembers]);
  const countForTab = (tab: RequestTab) => requests.filter((item) => tab === "deleted" ? item.is_deleted : !item.is_deleted && item.status === tab).length;
  const open = (request: MembershipRequest) => {
    setSelected(request); setEditing(false); setNotes(request.review_notes || "");
    setSectionReviews(request.section_reviews || {}); setPaymentStatus(request.payment_status || "pending"); setPublicVisibility("none"); setReplacementMemberId(null); setMessage("");
    resetWorkspaceScroll();
  };
  const close = () => { setSelected(null); setEditing(false); resetWorkspaceScroll(); };
  const saveReview = async () => {
    if (!selected) return;
    try {
      const saved = await updateAdminResource<object, MembershipRequest>(`/admin/membership-requests/${selected.id}`, token, { status: "under_review", review_notes: notes, section_reviews: sectionReviews });
      setRequests((current) => current.map((item) => item.id === saved.id ? saved : item)); setSelected(saved); setActiveTab("under_review"); setMessage("Review progress saved.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Review could not be saved"); }
  };
  const approve = async () => {
    if (!selected) return;
    try {
      const membership = await createAdminResource<object, MembershipRecord>(`/admin/membership-requests/${selected.id}/approve`, token, { payment_status: paymentStatus, payment_reference: paymentReference, start_date: startDate, tenure_months: tenureMonths, public_visibility: publicVisibility, replace_member_id: replacementMemberId });
      setMessage(`Approved. Membership ID ${membership.membership_id} issued.`); close(); setActiveTab("approved"); await loadRequests();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to approve request"); }
  };
  const reject = async () => {
    if (!selected) return;
    try { await createAdminResource(`/admin/membership-requests/${selected.id}/reject`, token); close(); setActiveTab("rejected"); setMessage("Membership request rejected."); await loadRequests(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Unable to reject request"); }
  };
  const deleteApplication = async (request: MembershipRequest) => {
    const suppliedReason = window.prompt(`Why is ${request.full_name}'s application being deleted?`);
    if (suppliedReason === null) return;
    const reason = suppliedReason.trim();
    if (reason.length < 3) {
      setMessage("Enter a clear deletion reason before continuing.");
      return;
    }
    if (!window.confirm(`Delete ${request.full_name}'s application?\n\nReason: ${reason}`)) return;
    try {
      await createAdminResource<{ reason: string }, MembershipRequest>(`/admin/membership-requests/${request.id}/delete`, token, { reason });
      if (selected?.id === request.id) close();
      setActiveTab("deleted");
      setMessage("Application moved to Deleted Applications.");
      await loadRequests();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Application could not be deleted");
    }
  };

  return <section className="adminPanel membershipApplicationsPanel">
    <div className="adminPanelHeading"><div><span>MEMBERSHIP</span><h1>Applications</h1></div><p>Review every section, save partial progress and complete the decision when ready.</p></div>
    <div className="adminSubTabs">{tabs.map((tab) => <button className={!selected && activeTab === tab.id ? "active" : ""} key={tab.id} onClick={() => { setActiveTab(tab.id); close(); }} type="button">{tab.label}<small>{countForTab(tab.id)}</small></button>)}{selected ? <button className="active adminRecordWorkspaceTab" type="button">Details<small>#{selected.id}</small></button> : null}</div>
    {!selected ? <div className="membershipApplicationTable adminDataTable">
      <div className="adminDataHeader"><span>Applicant</span><span>Pathway</span><span>Submitted</span><span>Payment</span><span>Review</span><span>Actions</span></div>
      {visible.map((request) => <article key={request.id}><strong>{request.full_name}<small>{request.email}</small></strong><span>{request.pathway}</span><time>{new Date(request.submitted_at).toLocaleDateString()}</time><i>{request.payment_status}</i><span>{activeTab === "deleted" ? request.status.replace("_", " ") : `${Object.values(request.section_reviews || {}).filter(Boolean).length}/${form?.sections.length || 0} tabs`}</span><div className="adminRowActions"><button aria-label={`View ${request.full_name}`} className="adminIconButton" onClick={() => open(request)} type="button"><Eye /></button>{isSuperAdmin && !request.is_deleted ? <button aria-label={`Delete ${request.full_name}'s application`} className="dangerIconButton" onClick={() => void deleteApplication(request)} title="Delete application" type="button"><Trash2 /></button> : null}</div></article>)}
      {!visible.length ? <p className="adminEmpty">No applications in this stage.</p> : null}
    </div> : null}
    {selected ? <div className="membershipApplicationViewer">
      <div className="membershipApplicationViewerHead"><div><small>APPLICATION #{selected.id}</small><h2>{selected.full_name}</h2><p>{selected.email} · {selected.pathway}</p>{selected.is_deleted ? <p className="membershipDeletionReason"><strong>Deleted:</strong> {selected.deletion_reason}</p> : null}</div><div>{!selected.is_deleted ? <button className="adminActionButton adminActionReview" onClick={() => setEditing((value) => !value)} type="button"><Pencil />{editing ? "Stop Reviewing" : "Review Application"}</button> : null}{isSuperAdmin && !selected.is_deleted ? <button className="adminActionButton adminActionDanger" onClick={() => void deleteApplication(selected)} type="button"><Trash2 />Delete Application</button> : null}<button aria-label="Close application" className="adminIconButton" onClick={close} type="button"><X /></button></div></div>
      <div className="membershipReviewTabs">{(form?.sections || []).map((section) => <article key={section.id}><header><div><strong>{section.title}</strong><small>{section.description}</small></div><label><input checked={Boolean(sectionReviews[section.id])} disabled={!editing} onChange={(event) => setSectionReviews({ ...sectionReviews, [section.id]: event.target.checked })} type="checkbox" />Reviewed</label></header><dl>{section.fields.map((field) => { const answer = selected.answers.find((item) => item.key === field.id); return <div key={field.id}><dt>{field.label}</dt><dd>{answer?.value || "Not supplied"}</dd></div>; })}</dl></article>)}</div>
      <label className="membershipReviewNotes">Review notes<textarea disabled={!editing || selected.is_deleted} rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
      {editing && selected.status !== "approved" && selected.status !== "rejected" ? <div className="approvalForm"><label>Payment Status<select value={paymentStatus} onChange={(event) => setPaymentStatus(event.target.value)}><option value="pending">Pending</option><option value="paid">Paid</option></select></label><label>Payment Reference<input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} /></label><label>Start Date<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label><label>Tenure (Months)<input min={1} max={120} type="number" value={tenureMonths} onChange={(event) => setTenureMonths(Number(event.target.value))} /></label><MemberPlacementFields aboutMembers={aboutMembers} onChange={setPublicVisibility} onReplacementChange={setReplacementMemberId} replacementMemberId={replacementMemberId} visibility={publicVisibility} /><p className="memberApprovalPositionNote">Public visibility is optional during approval. New members default to Not Displayed and can be added to About or Team later.</p><div className="approvalActions"><button className="adminActionButton adminActionSecondary" onClick={() => void saveReview()} type="button">Save Review</button><button className="adminActionButton adminActionPrimary" onClick={() => void approve()} type="button">Approve and Issue ID</button><button className="adminActionButton adminActionDanger" onClick={() => void reject()} type="button">Reject Application</button></div></div> : null}
    </div> : null}
    {message ? <div className="adminNotice">{message}</div> : null}
  </section>;
};
