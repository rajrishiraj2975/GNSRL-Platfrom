"use client";

import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import { FormEvent, Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { createContent, deleteAdminResource, getAdminResource, updateContent, uploadAdminDocument, uploadAdminImage } from "../api";
import { adminImageAccept, prepareAdminImage } from "../media";
import type { ContentDraft, ContentEntry, ContentWorkflowStatus } from "../types";
import { LoadingImage } from "../../components/LoadingImage";
import { AdminMediaGuidance } from "./AdminMediaGuidance";
import { AdminRichTextEditor } from "./AdminRichTextEditor";
import { AdminRequiredLabel } from "./AdminRequiredMark";
import { ContentApprovalActions } from "./ContentApprovalActions";
import { ContentPlacementActions } from "./ContentPlacementActions";
import { ShowcasePlacementActions } from "./ShowcasePlacementActions";
import { entriesInShowcaseSection, isShowcasePlaced, showcaseSections } from "../contentShowcaseSections";
import { InsightNewsSourcesPanel } from "./InsightNewsSourcesPanel";
import { ManagedContentImportPanel } from "./ManagedContentImportPanel";

type InsightsManagerPanelProps = { token: string; canApprove: boolean; canManagePlacement: boolean; canManageSources: boolean };
type InsightTab = "add" | "draft" | "pending" | "market_review" | "published" | "sources" | "unpublished" | "deleted";

const emptyDraft = (): ContentDraft => ({
  kind: "insight", header: "", image_url: "", description: "", content: "", external_url: "",
  is_published: true, content_type: "news", interview_format: "", author_name: "GNSRL Editorial Team",
  author_role: "", interviewer_name: "", published_at: new Date().toISOString().slice(0, 10), duration_label: "4 min read",
  topic: "", news_origin: "gnsrl", source_name: "GNSRL", news_source_id: null, is_featured: false, display_order: 0, workflow_status: "pending_approval", is_searchable: false, scheduled_at: "",
});

const statusOf = (entry: ContentEntry): ContentWorkflowStatus => entry.workflow_status || (entry.is_published ? "live" : "draft");
const statusLabel = (status: ContentWorkflowStatus) => status === "live"
  ? "OnScreen"
  : status === "record" ? "Search List" : ["non_searchable", "upcoming"].includes(status) ? "Unpublished" : status === "pending_approval" ? "Pending Approval" : status === "returned" ? "Returned" : status[0].toUpperCase() + status.slice(1);
const toDraft = (entry: ContentEntry): ContentDraft => {
  const status = statusOf(entry);
  return {
    ...entry,
    kind: "insight",
    content_type: entry.content_type || "news",
    interview_format: entry.interview_format || "",
    author_name: entry.author_name || "",
    author_role: entry.author_role || "",
    interviewer_name: entry.interviewer_name || "",
    published_at: entry.published_at || "",
    duration_label: entry.duration_label || "",
    topic: entry.topic || "",
    news_origin: entry.news_origin || "gnsrl",
    source_name: entry.source_name || (entry.news_origin === "market" ? "" : "GNSRL"),
    news_source_id: entry.news_source_id || null,
    is_featured: Boolean(entry.is_featured),
    display_order: entry.display_order || 0,
    workflow_status: status,
    is_searchable: status === "live" || status === "record",
    scheduled_at: entry.scheduled_at || "",
  };
};

export const InsightsManagerPanel = ({ token, canApprove, canManagePlacement, canManageSources }: InsightsManagerPanelProps) => {
  const [activeTab, setActiveTab] = useState<InsightTab>("published");
  const [entries, setEntries] = useState<ContentEntry[]>([]);
  const [draft, setDraft] = useState<ContentDraft>(emptyDraft);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadingDocument, setUploadingDocument] = useState(false);
  const [documentName, setDocumentName] = useState("");
  const [documentStatus, setDocumentStatus] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const tabCounts = useMemo(() => {
    const published = entries.filter((entry) => ["live", "record"].includes(statusOf(entry)));
    return {
      draft: entries.filter((entry) => ["draft", "returned"].includes(statusOf(entry))).length,
      pending: entries.filter((entry) => statusOf(entry) === "pending_approval").length,
      marketReview: entries.filter((entry) => statusOf(entry) === "pending_approval" && entry.news_origin === "market").length,
      published: published.length,
      onScreen: published.filter(isShowcasePlaced).length,
      searchable: published.filter((entry) => !isShowcasePlaced(entry)).length,
      unpublished: entries.filter((entry) => ["non_searchable", "upcoming"].includes(statusOf(entry))).length,
      deleted: entries.filter((entry) => statusOf(entry) === "deleted").length,
    };
  }, [entries]);

  const loadEntries = useCallback(() => getAdminResource<ContentEntry[]>("/admin/content?kind=insight", token).then(setEntries).catch((reason: Error) => setError(reason.message)), [token]);
  useEffect(() => { void loadEntries(); }, [loadEntries]);

  const visibleEntries = useMemo(() => entries.filter((entry) => {
    if (activeTab === "published") return ["live", "record"].includes(statusOf(entry));
    if (activeTab === "unpublished") return ["non_searchable", "upcoming"].includes(statusOf(entry));
    if (activeTab === "deleted") return statusOf(entry) === "deleted";
    if (activeTab === "pending") return statusOf(entry) === "pending_approval" && entry.news_origin !== "market";
    if (activeTab === "market_review") return statusOf(entry) === "pending_approval" && entry.news_origin === "market";
    if (activeTab === "draft") return ["draft", "returned"].includes(statusOf(entry));
    return false;
  }), [activeTab, entries]);

  const insightShowcaseGroups = useMemo(() => showcaseSections.insight
    .map((section) => ({ ...section, entries: entriesInShowcaseSection(visibleEntries, section) })), [visibleEntries]);
  const publishedGroups = useMemo(() => {
    const unplaced = visibleEntries.filter((entry) => !isShowcasePlaced(entry));
    return {
      gnsrlNews: unplaced.filter((entry) => ["news", "update"].includes(entry.content_type || "") && entry.news_origin !== "market"),
      marketNews: unplaced.filter((entry) => entry.content_type === "news" && entry.news_origin === "market"),
      explore: unplaced.filter((entry) => !(["news", "update"].includes(entry.content_type || ""))),
    };
  }, [visibleEntries]);
  const primaryEntries = activeTab === "published" ? [] : visibleEntries;

  const changeType = (contentType: NonNullable<ContentDraft["content_type"]>) => setDraft((current) => ({
    ...current,
    content_type: contentType,
    interview_format: contentType === "interview" ? current.interview_format || "video" : "",
    news_origin: contentType === "news" ? current.news_origin || "gnsrl" : "gnsrl",
  }));
  const resetEditor = () => { setDraft(emptyDraft()); setEditingId(null); setDocumentName(""); setDocumentStatus(""); setMessage(""); setError(""); };
  const editEntry = (entry: ContentEntry) => { setDraft(toDraft(entry)); setDocumentName(entry.document_url?.split("/").pop() || ""); setDocumentStatus(entry.document_url ? "Original Word document retained with this insight." : ""); setEditingId(entry.id); setActiveTab("add"); setMessage(""); setError(""); };

  const deleteEntry = async (entry: ContentEntry) => {
    if (!window.confirm(`Move “${entry.header}” to Deleted?\n\nThis removes the insight from the public website but retains it in Admin for recovery.`)) return;
    setDeletingId(entry.id);
    setMessage("");
    setError("");
    try {
      await deleteAdminResource<{ status: string; id: number }>(`/admin/content/${entry.id}`, token);
      setEntries((current) => current.map((item) => item.id === entry.id
        ? { ...item, workflow_status: "deleted", is_published: false, is_searchable: false }
        : item));
      if (editingId === entry.id) resetEditor();
      setMessage(`Insight “${entry.header}” moved to Deleted.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Insight could not be deleted");
    } finally {
      setDeletingId(null);
    }
  };

  const applyEntryUpdate = (updated: ContentEntry, notice: string) => {
    setEntries((current) => current.map((item) => item.id === updated.id ? updated : item));
    setMessage(notice);
    void loadEntries();
  };

  const handleImage = async (image?: File) => {
    if (!image) return;
    setUploading(true); setError("");
    try {
      const preparedImage = await prepareAdminImage(image, "insight");
      const { url } = await uploadAdminImage(preparedImage, token);
      setDraft((current) => ({ ...current, image_url: url }));
      setMessage("Image prepared to the standard Insight card crop.");
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Image upload failed"); }
    finally { setUploading(false); }
  };

  const handleDocument = async (document?: File) => {
    if (!document) return;
    if (!document.name.toLowerCase().endsWith(".docx")) { setDocumentStatus("Upload a DOCX Word document."); setError("Upload a DOCX Word document."); return; }
    if (document.size > 20 * 1024 * 1024) { setDocumentStatus("Document exceeds the 20 MB upload limit."); setError("Document exceeds the 20 MB upload limit."); return; }
    const mode = draft.content_type === "interview" && draft.interview_format === "q-and-a" ? "qa" : "standard";
    try {
      setUploadingDocument(true); setDocumentStatus("Uploading and standardising the document…"); setMessage(""); setError("");
      const uploaded = await uploadAdminDocument(document, "insight", token, mode);
      setDocumentName(uploaded.file_name);
      setDraft((current) => ({
        ...current,
        document_url: uploaded.url,
        header: uploaded.title || current.header,
        description: uploaded.summary_html || current.description,
        content: uploaded.content_html || current.content,
      }));
      const status = `Imported ${uploaded.image_count} figure${uploaded.image_count === 1 ? "" : "s"}, ${uploaded.table_count} table${uploaded.table_count === 1 ? "" : "s"} and ${uploaded.link_count || 0} link${uploaded.link_count === 1 ? "" : "s"}. Review the standardised content before submission.`;
      setDocumentStatus(status); setMessage(status);
    } catch (reason) {
      const status = reason instanceof Error ? reason.message : "Document upload failed";
      setDocumentStatus(status); setError(status);
    } finally {
      setUploadingDocument(false);
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault(); setMessage(""); setError("");
    if (draft.content_type === "interview" && draft.interview_format === "video" && !draft.external_url.trim()) {
      setError("Add a YouTube or external video link before saving a video interview.");
      return;
    }
    if (draft.content_type === "news" && draft.news_origin === "market" && (!draft.source_name?.trim() || !draft.external_url.trim())) {
      setError("Market news needs both the original source name and article URL before review.");
      return;
    }
    try {
      const saved = editingId ? await updateContent(editingId, draft, token) : await createContent(draft, token);
      setEntries((current) => editingId ? current.map((entry) => entry.id === saved.id ? saved : entry) : [saved, ...current]);
      const wasEditing = Boolean(editingId);
      resetEditor();
      setMessage(`Insight ${wasEditing ? "updated and resubmitted" : "submitted"} for approval.`);
      setActiveTab("pending");
      await loadEntries();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Insight could not be saved"); }
  };

  const renderEntryRow = (entry: ContentEntry) => {
    const status = statusOf(entry);
    const displayStatus = activeTab === "published"
      ? isShowcasePlaced(entry) ? "OnScreen" : "Search List"
      : statusLabel(status);
    return <article key={entry.id}>{entry.image_url ? <LoadingImage src={entry.image_url} alt="" /> : <div className="contentImagePlaceholder" />}<strong>{entry.header}{entry.review_comment ? <small>{entry.review_comment}</small> : null}</strong><span>{entry.content_type || "Insight"}{entry.interview_format ? ` · ${entry.interview_format}` : entry.news_origin === "market" ? ` · ${entry.source_name}` : ""}</span><span>{entry.scheduled_at || entry.published_at || "—"}</span><i>{displayStatus}</i><div className="contentDisplayCell">{["live", "record"].includes(status) && canManagePlacement ? <ShowcasePlacementActions entry={entry} entries={entries} token={token} onChanged={() => void loadEntries()} onError={setError} /> : <span className="contentDisplayUnavailable">—</span>}</div><div className="adminRowActions"><button onClick={() => editEntry(entry)} title="Edit" type="button"><Pencil /></button><a href={entry.news_origin === "market" ? entry.external_url : `/insights/${entry.slug}`} rel="noreferrer" target="_blank" title="Open"><ExternalLink /></a><ContentPlacementActions canManagePlacement={canManagePlacement} canPublish={canApprove} entry={entry} token={token} onComplete={applyEntryUpdate} onError={setError} showcaseManaged />{status !== "deleted" && canApprove ? <button aria-label={`Delete ${entry.header}`} className="dangerIconButton" disabled={deletingId === entry.id} onClick={() => void deleteEntry(entry)} title="Move insight to Deleted" type="button"><Trash2 /></button> : null}</div>{["pending", "market_review"].includes(activeTab) && canApprove ? <ContentApprovalActions entry={entry} token={token} onComplete={applyEntryUpdate} onError={setError} /> : null}</article>;
  };

  return (
    <section className="adminPanel insightsAdminPanel">
      <div className="adminPanelHeading"><div><span>INSIGHTS</span><h1>Editorial workspace</h1></div><p>Feature two records, keep every approved item searchable in Explore, and review external news before it can reach the public News Desk.</p></div>
      <div className="adminSubTabs contentWorkflowTabs"><button className={activeTab === "add" ? "active" : ""} onClick={() => { resetEditor(); setActiveTab("add"); }} type="button">Add</button><button className={activeTab === "pending" ? "active" : ""} onClick={() => setActiveTab("pending")} type="button">Review ({tabCounts.pending - tabCounts.marketReview})</button><button className={activeTab === "market_review" ? "active" : ""} onClick={() => setActiveTab("market_review")} type="button">Market Review ({tabCounts.marketReview})</button><button className={activeTab === "draft" ? "active" : ""} onClick={() => setActiveTab("draft")} type="button">Returned ({tabCounts.draft})</button><button className={activeTab === "published" ? "active" : ""} onClick={() => setActiveTab("published")} type="button">Published ({tabCounts.published})</button><button className={activeTab === "sources" ? "active" : ""} onClick={() => setActiveTab("sources")} type="button">Sources</button><button className={activeTab === "unpublished" ? "active" : ""} onClick={() => setActiveTab("unpublished")} type="button">Unpublished ({tabCounts.unpublished})</button><button className={activeTab === "deleted" ? "active" : ""} onClick={() => setActiveTab("deleted")} type="button">Deleted ({tabCounts.deleted})</button></div>
      {activeTab === "sources" ? <InsightNewsSourcesPanel canManage={canManageSources} token={token} /> : null}
      {activeTab === "add" ? <form className="contentEditor insightEditor" onSubmit={save}>
        <div className="contentEditorHeading"><h2>{editingId ? "Edit insight" : "Add insight"}</h2>{editingId ? <button className="secondary" onClick={resetEditor} type="button">Cancel Edit</button> : null}</div>
        <div className="contentEditorColumns"><label>Content type<select value={draft.content_type} onChange={(event) => changeType(event.target.value as NonNullable<ContentDraft["content_type"]>)}><option value="interview">Interview</option><option value="news">News</option><option value="perspective">Perspective</option><option value="update">Update</option></select></label><div className="approvalSubmissionNote"><strong>Submission status</strong><span>{draft.review_comment ? "Returned for correction" : "Pending Approval"}</span><small>New and edited insights are reviewed before publication.</small></div></div>
        {draft.review_comment ? <p className="approvalReturnComment"><strong>Correction requested:</strong> {draft.review_comment}</p> : null}
        {draft.content_type === "interview" ? <label>Interview format<select value={draft.interview_format} onChange={(event) => setDraft({ ...draft, interview_format: event.target.value as "video" | "q-and-a" })}><option value="video">Video</option><option value="q-and-a">Written Q&amp;A</option></select></label> : null}
        {draft.content_type === "news" ? <div className="contentEditorColumns"><label>News origin<select value={draft.news_origin || "gnsrl"} onChange={(event) => setDraft({ ...draft, news_origin: event.target.value as "gnsrl" | "market", source_name: event.target.value === "gnsrl" ? "GNSRL" : "" })}><option value="gnsrl">GNSRL News</option><option value="market">Market News</option></select></label><label>{draft.news_origin === "market" ? <AdminRequiredLabel>Original source</AdminRequiredLabel> : "Publisher"}<input required={draft.news_origin === "market"} value={draft.source_name || ""} onChange={(event) => setDraft({ ...draft, source_name: event.target.value })} /></label></div> : null}
        {draft.workflow_status === "upcoming" ? <label>Scheduled date and time<input type="datetime-local" value={draft.scheduled_at || ""} onChange={(event) => setDraft({ ...draft, scheduled_at: event.target.value })} /></label> : null}
        <label><AdminRequiredLabel>Title</AdminRequiredLabel><input required maxLength={240} value={draft.header} onChange={(event) => setDraft({ ...draft, header: event.target.value })} /></label>
        <AdminRichTextEditor label="Standfirst / card summary" helperText="Use one or two sentences introducing this insight. Guest details belong in the Guest fields below." minHeight={90} value={draft.description} onChange={(description) => setDraft({ ...draft, description })} />
        <div className="contentEditorColumns"><label>{draft.content_type === "interview" ? <AdminRequiredLabel>Interview guest</AdminRequiredLabel> : "Guest or author"}<input required={draft.content_type === "interview"} value={draft.author_name || ""} onChange={(event) => setDraft({ ...draft, author_name: event.target.value })} /></label><label>{draft.content_type === "interview" ? <AdminRequiredLabel>Role or organization</AdminRequiredLabel> : "Role or organization"}<input required={draft.content_type === "interview"} value={draft.author_role || ""} onChange={(event) => setDraft({ ...draft, author_role: event.target.value })} /></label></div>
        {draft.content_type === "interview" ? <label><AdminRequiredLabel>Interviewed by</AdminRequiredLabel><input required value={draft.interviewer_name || ""} onChange={(event) => setDraft({ ...draft, interviewer_name: event.target.value })} placeholder="Name of interviewer or GNSRL Editorial Team" /></label> : null}
        <div className="contentEditorColumns"><label>Publication date<input type="date" value={draft.published_at || ""} onChange={(event) => setDraft({ ...draft, published_at: event.target.value })} /></label><label>Duration or read time<input placeholder="24 min or 6 min read" value={draft.duration_label || ""} onChange={(event) => setDraft({ ...draft, duration_label: event.target.value })} /></label></div>
        <label>Topic<input placeholder="Neuro Rights" value={draft.topic || ""} onChange={(event) => setDraft({ ...draft, topic: event.target.value })} /></label>
        <ManagedContentImportPanel documentName={documentName} documentUrl={draft.document_url} onDocument={(file) => void handleDocument(file)} uploading={uploadingDocument} uploadStatus={documentStatus} />
        <AdminRichTextEditor
          label="Body, transcript or Q&A"
          mode={draft.content_type === "interview" && draft.interview_format === "q-and-a" ? "qa" : "standard"}
          helperText={draft.content_type === "interview" && draft.interview_format === "q-and-a" ? "Use Question / section for every prompt and Paragraph for every answer. The + Q&A button adds a correctly structured pair." : undefined}
          value={draft.content}
          onChange={(content) => setDraft({ ...draft, content })}
        />
        <label>{draft.content_type === "news" && draft.news_origin === "market" ? <AdminRequiredLabel>Original article URL</AdminRequiredLabel> : draft.content_type === "news" ? "External news URL (optional)" : draft.interview_format === "video" ? <AdminRequiredLabel>YouTube or video platform URL</AdminRequiredLabel> : "External source URL"}<input placeholder={draft.interview_format === "video" ? "https://youtube.com/watch?v=…" : "https://"} required={(draft.content_type === "interview" && draft.interview_format === "video") || (draft.content_type === "news" && draft.news_origin === "market")} type="url" value={draft.external_url} onChange={(event) => setDraft({ ...draft, external_url: event.target.value })} />{draft.content_type === "interview" && draft.interview_format === "video" ? <small>This mandatory link opens when a visitor selects Watch Interview.</small> : draft.content_type === "news" && draft.news_origin === "market" ? <small>Visitors are sent to the original publisher. Imported wording must be reviewed before approval.</small> : null}</label>
        <label>Image URL<input placeholder="Upload an image or paste its URL" value={draft.image_url} onChange={(event) => setDraft({ ...draft, image_url: event.target.value })} /></label>
        <label>Upload image<input accept={adminImageAccept} disabled={uploading} type="file" onChange={(event) => void handleImage(event.target.files?.[0])} /><AdminMediaGuidance context="insight" /></label>
        {draft.image_url ? <LoadingImage src={draft.image_url} alt="Insight preview" /> : null}
        <div className="insightEditorToggles"><div className="approvalSubmissionNote"><strong>Featured placement</strong><span>Set after approval</span><small>Published records can be moved into either of the two Featured positions.</small></div><label className="adminToggle"><input checked={draft.workflow_status === "live" || draft.workflow_status === "record"} disabled type="checkbox" />{draft.workflow_status === "non_searchable" ? "Admin only and excluded from website search" : draft.workflow_status === "record" ? "Available in website search only" : draft.workflow_status === "live" ? "Displayed OnScreen and available in website search" : "Public visibility begins after workflow placement"}</label></div>
        <button disabled={uploading || uploadingDocument} type="submit">{uploadingDocument ? "Importing document…" : editingId ? "Resubmit Insight for Approval" : "Submit Insight for Approval"}</button>{message ? <small className="adminSuccess">{message}</small> : null}{error ? <small className="adminError">{error}</small> : null}
      </form> : activeTab !== "sources" ? <div className="adminDataTable contentAdminTable insightAdminTable">
        <div className="adminDataHeader"><span>Image</span><span>Title</span><span>Type</span><span>Date</span><span>Status</span><span>Public display</span><span>Actions</span></div>
        {activeTab === "published" ? insightShowcaseGroups.map((group) => <Fragment key={group.value}><div className="contentPlacementGroupHeader"><strong>{group.label}</strong><span>{group.entries.length}/{group.capacity}</span></div>{group.entries.map(renderEntryRow)}</Fragment>) : null}
        {primaryEntries.map(renderEntryRow)}
        {activeTab === "published" ? <><div className="contentPlacementGroupHeader"><strong>Explore</strong><span>{publishedGroups.explore.length}</span></div>{publishedGroups.explore.map(renderEntryRow)}<div className="contentPlacementGroupHeader"><strong>GNSRL Newsroom</strong><span>{publishedGroups.gnsrlNews.length}</span></div>{publishedGroups.gnsrlNews.map(renderEntryRow)}<div className="contentPlacementGroupHeader"><strong>Market Watch</strong><span>{publishedGroups.marketNews.length}</span></div>{publishedGroups.marketNews.map(renderEntryRow)}</> : null}
        {!visibleEntries.length ? <p className="adminEmpty">No insights in this view.</p> : null}
      </div> : null}
      {(message || error) && activeTab !== "add" ? <p className={error ? "adminError" : "adminNotice"} role="status">{error || message}</p> : null}
    </section>
  );
};
