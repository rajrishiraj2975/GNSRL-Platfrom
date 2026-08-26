"use client";

import { Eye, Reply, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getAdminResource, updateAdminResource } from "../api";
import type { ContactEnquiry } from "../types";

type ContactEnquiriesPanelProps = { token: string };

export const ContactEnquiriesPanel = ({ token }: ContactEnquiriesPanelProps) => {
  const [enquiries, setEnquiries] = useState<ContactEnquiry[]>([]);
  const [activeTab, setActiveTab] = useState<"new" | "replied">("new");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { getAdminResource<ContactEnquiry[]>("/admin/contact-enquiries", token).then(setEnquiries).catch((reason) => setError(reason.message)); }, [token]);
  const visible = useMemo(() => enquiries.filter((item) => activeTab === "replied" ? item.status === "responded" || item.status === "archived" : item.status === "new" || item.status === "in_review"), [activeTab, enquiries]);
  const selected = enquiries.find((item) => item.id === selectedId) || null;
  const open = (item: ContactEnquiry) => { setSelectedId(item.id); setReplyText(item.reply_text || ""); };
  const saveReply = async (send: boolean) => {
    if (!selected) return;
    try {
      const saved = await updateAdminResource<object, ContactEnquiry>(`/admin/contact-enquiries/${selected.id}`, token, { status: send ? "responded" : "in_review", reply_text: replyText });
      setEnquiries((current) => current.map((item) => item.id === saved.id ? saved : item)); if (send) { setActiveTab("replied"); setSelectedId(null); }
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Reply could not be saved"); }
  };
  return <section className="adminPanel contactEnquiryPanel">
    <div className="adminPanelHeading"><div><span>CONTACT ENQUIRIES</span><h1>Enquiries</h1></div><p>Review every enquiry, save reply work and retain received and replied dates.</p></div>
    <div className="adminSubTabs"><button className={activeTab === "new" ? "active" : ""} onClick={() => { setActiveTab("new"); setSelectedId(null); }} type="button">New</button><button className={activeTab === "replied" ? "active" : ""} onClick={() => { setActiveTab("replied"); setSelectedId(null); }} type="button">Replied</button></div>
    <div className="adminDataTable contactEnquiryTable"><div className="adminDataHeader"><span>Contact</span><span>Interest</span><span>Generated</span><span>Replied</span><span>Status</span><span>Actions</span></div>{visible.map((item) => <article key={item.id}><strong>{item.full_name}<small>{item.email}</small></strong><span>{item.area_of_interest}</span><time>{new Date(item.submitted_at).toLocaleString()}</time><time>{item.replied_at ? new Date(item.replied_at).toLocaleString() : "—"}</time><i>{item.status.replace("_", " ")}</i><div className="adminRowActions"><button aria-label="View enquiry" onClick={() => open(item)} type="button"><Eye /></button><button aria-label="Reply to enquiry" onClick={() => open(item)} type="button"><Reply /></button></div></article>)}{!visible.length ? <p className="adminEmpty">No enquiries in this view.</p> : null}</div>
    {selected ? <article className="contactReplyEditor"><header><div><small>ENQUIRY #{selected.id}</small><h2>{selected.full_name}</h2></div><button aria-label="Close enquiry" className="adminIconButton" onClick={() => setSelectedId(null)} type="button"><X /></button></header><dl><div><dt>E-mail</dt><dd><a href={`mailto:${selected.email}`}>{selected.email}</a></dd></div><div><dt>Mobile</dt><dd>{selected.mobile}</dd></div><div><dt>Area</dt><dd>{selected.area_of_interest}</dd></div></dl><div className="contactEnquiryMessage"><strong>Message</strong><p>{selected.description}</p></div><label>Reply<textarea rows={5} value={replyText} onChange={(event) => setReplyText(event.target.value)} /></label><div className="approvalActions"><button className="secondary" onClick={() => void saveReply(false)} type="button">Save Draft</button><a className="button secondaryButton" href={`mailto:${selected.email}?subject=${encodeURIComponent(`Re: Your GNSRL enquiry`)}&body=${encodeURIComponent(replyText)}`}>Open E-mail</a><button disabled={!replyText.trim()} onClick={() => void saveReply(true)} type="button">Mark Replied</button></div></article> : null}
    {error ? <p className="adminError">{error}</p> : null}
  </section>;
};
