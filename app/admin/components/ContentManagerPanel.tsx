"use client";

import { FormEvent, Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import { createContent, deleteAdminResource, getAdminResource, updateContent, uploadAdminDocument, uploadAdminImage } from "../api";
import { adminImageAccept, validateAdminImage } from "../media";
import type { ContentDraft, ContentEntry, ContentWorkflowStatus, PublicationAuthor } from "../types";
import { LoadingImage } from "../../components/LoadingImage";
import { AdminMediaGuidance } from "./AdminMediaGuidance";
import { AdminRichTextEditor } from "./AdminRichTextEditor";
import { PublicationCategoriesPanel } from "./PublicationCategoriesPanel";
import { programDomainOptions } from "../../data/contentTaxonomy";
import type { PublicationCategory } from "../types";
import { ScholarlyPublicationFields } from "./ScholarlyPublicationFields";
import { AdminRequiredLabel } from "./AdminRequiredMark";
import { ContentApprovalActions } from "./ContentApprovalActions";
import { ContentPlacementActions } from "./ContentPlacementActions";
import { ManagedContentImportPanel } from "./ManagedContentImportPanel";
import { ShowcasePlacementActions } from "./ShowcasePlacementActions";
import { entriesInShowcaseSection, isShowcasePlaced, showcaseSections } from "../contentShowcaseSections";

type ContentManagerPanelProps = { kind: "program" | "publication"; token: string; canApprove: boolean; canManagePlacement?: boolean };
type ContentTab = "add" | "categories" | "draft" | "pending" | "published" | "unpublished" | "deleted";

const createEmptyDraft = (kind: ContentManagerPanelProps["kind"]): ContentDraft => ({
  kind,
  header: "",
  image_url: "",
  description: "",
  content: "",
  external_url: "",
  is_published: false,
  workflow_status: "pending_approval",
  is_searchable: false,
  scheduled_at: "",
  domains: [],
  category_id: null,
  publication_mode: "hosted",
  publication_authors: [],
  keywords: [],
});

const importedPublicationAuthors = (value: string): PublicationAuthor[] => value
  .split(/\s*;\s*|\n+/)
  .map((name) => name.trim())
  .filter(Boolean)
  .map((name, index) => ({
    id: `imported-author-${index + 1}`,
    source: "external",
    member_id: null,
    name,
    affiliation: "",
  }));

const entryStatus = (entry: ContentEntry): ContentWorkflowStatus => entry.workflow_status || (entry.is_published ? "live" : "draft");
const statusLabel = (status: ContentWorkflowStatus) => status === "live"
  ? "OnScreen"
  : status === "record" ? "Search List" : ["non_searchable", "upcoming"].includes(status) ? "Unpublished" : status === "pending_approval" ? "Pending Approval" : status === "returned" ? "Returned" : status[0].toUpperCase() + status.slice(1);

export const ContentManagerPanel = ({ kind, token, canApprove, canManagePlacement = false }: ContentManagerPanelProps) => {
  const [activeTab, setActiveTab] = useState<ContentTab>("published");
  const [entries, setEntries] = useState<ContentEntry[]>([]);
  const [categories, setCategories] = useState<PublicationCategory[]>([]);
  const [draft, setDraft] = useState<ContentDraft>(() => createEmptyDraft(kind));
  const [editingId, setEditingId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadingDocument, setUploadingDocument] = useState(false);
  const [documentName, setDocumentName] = useState("");
  const [documentStatus, setDocumentStatus] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const label = kind === "program" ? "Program" : "Library Record";
  const tabCounts = useMemo(() => {
    const published = entries.filter((entry) => ["live", "record"].includes(entryStatus(entry)));
    return {
      draft: entries.filter((entry) => ["draft", "returned"].includes(entryStatus(entry))).length,
      pending: entries.filter((entry) => entryStatus(entry) === "pending_approval").length,
      published: published.length,
      onScreen: kind === "publication" ? published.filter(isShowcasePlaced).length : published.filter((entry) => entryStatus(entry) === "live").length,
      searchable: kind === "publication" ? published.filter((entry) => !isShowcasePlaced(entry)).length : published.filter((entry) => entryStatus(entry) === "record").length,
      unpublished: entries.filter((entry) => ["non_searchable", "upcoming"].includes(entryStatus(entry))).length,
      deleted: entries.filter((entry) => entryStatus(entry) === "deleted").length,
    };
  }, [entries, kind]);

  const load = useCallback(() => getAdminResource<ContentEntry[]>(`/admin/content?kind=${kind}`, token).then(setEntries).catch((error: Error) => setMessage(error.message)), [kind, token]);
  const loadCategories = useCallback(() => kind === "publication"
    ? getAdminResource<PublicationCategory[]>("/admin/publication-categories", token)
      .then(setCategories)
      .catch((error: Error) => setMessage(error.message))
    : Promise.resolve(), [kind, token]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void loadCategories(); }, [loadCategories]);

  const visibleEntries = useMemo(() => entries.filter((entry) => {
    if (activeTab === "published") return ["live", "record"].includes(entryStatus(entry));
    if (activeTab === "unpublished") return ["non_searchable", "upcoming"].includes(entryStatus(entry));
    if (activeTab === "deleted") return entryStatus(entry) === "deleted";
    if (activeTab === "pending") return entryStatus(entry) === "pending_approval";
    if (activeTab === "draft") return ["draft", "returned"].includes(entryStatus(entry));
    return false;
  }), [activeTab, entries]);

  const onScreenEntries = useMemo(() => visibleEntries
    .filter((entry) => entryStatus(entry) === "live")
    .sort((first, second) => {
      const firstOrder = first.display_order && first.display_order > 0 ? first.display_order : Number.MAX_SAFE_INTEGER;
      const secondOrder = second.display_order && second.display_order > 0 ? second.display_order : Number.MAX_SAFE_INTEGER;
      return firstOrder - secondOrder || first.id - second.id;
    }), [visibleEntries]);
  const publicationShowcaseGroups = useMemo(() => kind === "publication"
    ? showcaseSections.publication.map((section) => ({ ...section, entries: entriesInShowcaseSection(visibleEntries, section) }))
    : [], [kind, visibleEntries]);
  const searchableEntries = useMemo(() => visibleEntries.filter((entry) => kind === "publication"
    ? !isShowcasePlaced(entry)
    : entryStatus(entry) === "record"), [kind, visibleEntries]);
  const primaryEntries = activeTab === "published"
    ? kind === "publication" ? [] : onScreenEntries
    : visibleEntries;

  const resetEditor = () => { setDraft(createEmptyDraft(kind)); setEditingId(null); setDocumentName(""); setDocumentStatus(""); setMessage(""); };
  const editEntry = (entry: ContentEntry) => {
    const status = entryStatus(entry);
    setDraft({ ...entry, workflow_status: status, is_searchable: status === "live" || status === "record", scheduled_at: entry.scheduled_at || "" });
    setDocumentName(entry.document_url?.split("/").pop() || "");
    setDocumentStatus(entry.document_url ? `Original Word document retained with this ${kind === "program" ? "program" : "Library record"}.` : "");
    setEditingId(entry.id);
    setActiveTab("add");
    setMessage("");
  };

  const deleteEntry = async (entry: ContentEntry) => {
    const recordName = kind === "program" ? "program" : "Library record";
    if (!window.confirm(`Move “${entry.header}” to Deleted?\n\nThis removes the ${recordName} from the public website but retains it in Admin for recovery.`)) return;
    try {
      setDeletingId(entry.id);
      setMessage("");
      await deleteAdminResource<{ status: string; id: number }>(`/admin/content/${entry.id}`, token);
      setEntries((current) => current.map((item) => item.id === entry.id
        ? { ...item, workflow_status: "deleted", is_published: false, is_searchable: false }
        : item));
      if (editingId === entry.id) resetEditor();
      setMessage(`${kind === "program" ? "Program" : "Library record"} “${entry.header}” moved to Deleted.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `${kind === "program" ? "Program" : "Library record"} could not be deleted`);
    } finally {
      setDeletingId(null);
    }
  };

  const applyEntryUpdate = (updated: ContentEntry, notice: string) => {
    setEntries((current) => current.map((item) => item.id === updated.id ? updated : item));
    setMessage(notice);
    void load();
  };

  const handleImage = async (image?: File) => {
    if (!image) return;
    setMessage("");
    try {
      validateAdminImage(image);
      setUploading(true);
      const { url } = await uploadAdminImage(image, token);
      setDraft((current) => ({ ...current, image_url: url }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Image upload failed");
    } finally {
      setUploading(false);
    }
  };
  const handleDocument = async (document?: File) => {
    if (!document) return;
    if (!document.name.toLowerCase().endsWith(".docx")) { setDocumentStatus("Upload a DOCX Word document."); setMessage("Upload a DOCX Word document."); return; }
    if (document.size > 20 * 1024 * 1024) { setDocumentStatus("Document exceeds the 20 MB upload limit."); setMessage("Document exceeds the 20 MB upload limit."); return; }
    try {
      setUploadingDocument(true); setDocumentStatus("Uploading and standardising the document…"); setMessage("");
      const uploaded = await uploadAdminDocument(document, kind, token);
      setDocumentName(uploaded.file_name);
      setDraft((current) => kind === "publication" ? ({
        ...current,
        document_url: uploaded.url,
        header: uploaded.title || "",
        publication_authors: importedPublicationAuthors(uploaded.authors || ""),
        author_name: uploaded.authors || "",
        affiliations: "",
        description: uploaded.abstract_html || "",
        keywords: uploaded.keywords || [],
        content: uploaded.content_html || "",
        references_html: uploaded.references_html || "",
      }) : ({
        ...current,
        document_url: uploaded.url,
        header: uploaded.title || current.header,
        description: uploaded.summary_html || current.description,
        content: uploaded.content_html || current.content,
      }));
      const extracted = kind === "publication"
        ? [uploaded.abstract_html ? "Abstract" : "", uploaded.keywords?.length ? "Keywords" : "", uploaded.references_html ? "References" : ""].filter(Boolean).join(", ")
        : [uploaded.link_count ? `${uploaded.link_count} link${uploaded.link_count === 1 ? "" : "s"}` : "", uploaded.title ? "title" : ""].filter(Boolean).join(", ");
      const status = `Imported ${uploaded.image_count} figure${uploaded.image_count === 1 ? "" : "s"} and ${uploaded.table_count} table${uploaded.table_count === 1 ? "" : "s"}${extracted ? `; retained ${extracted}` : ""}. Review the standardised content before submission.`;
      setDocumentStatus(status); setMessage(status);
    } catch (error) { const status = error instanceof Error ? error.message : "Document upload failed"; setDocumentStatus(status); setMessage(status); }
    finally { setUploadingDocument(false); }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (kind === "publication" && draft.publication_mode === "hosted" && !draft.document_url) {
      setMessage("Upload the approved DOCX manuscript.");
      return;
    }
    if (kind === "publication" && draft.publication_mode === "external" && !draft.external_url) {
      setMessage("Add the external DOI or source link.");
      return;
    }
    if (kind === "program" && !(draft.domains?.length)) {
      setMessage("Select at least one program domain.");
      return;
    }
    if (kind === "publication" && !draft.category_id) {
      setMessage("Select a publication category.");
      return;
    }
    if (kind === "publication" && !draft.publication_authors?.length) {
      setMessage("Add at least one Library author.");
      return;
    }
    if (kind === "publication" && draft.publication_authors?.some((author) => !author.name.trim() || !author.affiliation.trim())) {
      setMessage("Enter the name and affiliation for every Library author.");
      return;
    }
    try {
      const saved = editingId ? await updateContent(editingId, draft, token) : await createContent(draft, token);
      setEntries((current) => editingId ? current.map((entry) => entry.id === saved.id ? saved : entry) : [saved, ...current]);
      setMessage(`${label} ${editingId ? "updated and resubmitted" : "submitted"} for approval.`);
      setDraft(createEmptyDraft(kind));
      setEditingId(null);
      setActiveTab("pending");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `${label} could not be saved`);
    }
  };

  const renderEntryRow = (entry: ContentEntry, index = 0) => {
    const status = entryStatus(entry);
    const displayStatus = activeTab === "published" && kind === "publication"
      ? isShowcasePlaced(entry) ? "OnScreen" : "Search List"
      : statusLabel(status);
    return <article key={entry.id}>{kind === "publication" ? <div className="libraryTypeBadge">{entry.category_name || "Record"}</div> : entry.image_url ? <LoadingImage src={entry.image_url} alt="" /> : <div className="contentImagePlaceholder" />}<strong>{entry.header}<small>{entry.review_comment || (kind === "program" ? entry.domains?.join(" · ") || "No domain assigned" : [entry.author_name, entry.doi ? `DOI ${entry.doi}` : ""].filter(Boolean).join(" · ") || "Metadata pending")}</small></strong><i>{displayStatus}</i><span>{entry.scheduled_at || entry.published_at || "—"}</span><span>{["live", "record"].includes(status) ? "Yes" : "No"}</span>{kind === "publication" ? <div className="contentDisplayCell">{["live", "record"].includes(status) && canManagePlacement ? <ShowcasePlacementActions entry={entry} entries={entries} token={token} onChanged={() => void load()} onError={setMessage} /> : <span className="contentDisplayUnavailable">—</span>}</div> : null}<div className="adminRowActions"><button onClick={() => editEntry(entry)} title="Edit" type="button"><Pencil /></button><a href={entry.external_url || (kind === "program" ? `/programs/${entry.slug}` : `/publications/${entry.slug}`)} rel="noreferrer" target="_blank" title="Open"><ExternalLink /></a><ContentPlacementActions canManagePlacement={kind === "program" ? canApprove : canManagePlacement} canPublish={canApprove} entry={entry} token={token} onComplete={applyEntryUpdate} onError={setMessage} showcaseManaged={kind === "publication"} onScreenPosition={kind === "program" && activeTab === "published" && status === "live" ? { index, total: onScreenEntries.length } : undefined} />{status !== "deleted" && canApprove ? <button aria-label={`Delete ${entry.header}`} className="dangerIconButton" disabled={deletingId === entry.id} onClick={() => void deleteEntry(entry)} title={kind === "program" ? "Move program to Deleted" : "Move Library record to Deleted"} type="button"><Trash2 /></button> : null}</div>{activeTab === "pending" && canApprove ? <ContentApprovalActions entry={entry} token={token} onComplete={applyEntryUpdate} onError={setMessage} /> : null}</article>;
  };

  return (
    <section className="adminPanel contentWorkflowPanel">
      <div className="adminPanelHeading"><div><span>{kind === "publication" ? "RESEARCH LIBRARY" : "PROGRAMS"}</span><h1>Manage {kind === "publication" ? "scholarly records" : "programs"}</h1></div><p>{kind === "publication" ? "Current Research and Latest Research each hold four documents. Search List has no Admin limit; its first eight appear initially on the public page. Move and reorder records here, choosing a replacement only when a four-document section is full." : "Approved programs enter Published and the Search List. Select up to eight for OnScreen display, or move a program to Unpublished to remove it from the public website."}</p></div>
      <div className="adminSubTabs contentWorkflowTabs">
        {kind === "publication" ? <button className={activeTab === "categories" ? "active" : ""} onClick={() => setActiveTab("categories")} type="button">Categories ({categories.length})</button> : null}
        <button className={activeTab === "add" ? "active" : ""} onClick={() => { resetEditor(); setActiveTab("add"); }} type="button">Add</button>
        <button className={activeTab === "pending" ? "active" : ""} onClick={() => setActiveTab("pending")} type="button">Pending ({tabCounts.pending})</button>
        <button className={activeTab === "draft" ? "active" : ""} onClick={() => setActiveTab("draft")} type="button">Returned ({tabCounts.draft})</button>
        <button className={activeTab === "published" ? "active" : ""} onClick={() => setActiveTab("published")} type="button">Published ({tabCounts.published})</button>
        <button className={activeTab === "unpublished" ? "active" : ""} onClick={() => setActiveTab("unpublished")} type="button">Unpublished ({tabCounts.unpublished})</button>
        <button className={activeTab === "deleted" ? "active" : ""} onClick={() => setActiveTab("deleted")} type="button">Deleted ({tabCounts.deleted})</button>
      </div>
      {activeTab === "add" ? (
        <form className="contentEditor contentWorkflowEditor" onSubmit={save}>
          <div className="contentEditorHeading"><h2>{editingId ? `Edit ${label}` : `Add ${label}`}</h2>{editingId ? <button className="secondary" onClick={resetEditor} type="button">Cancel Edit</button> : null}</div>
          <div className="contentEditorColumns"><label><AdminRequiredLabel>Title</AdminRequiredLabel><input required value={draft.header} onChange={(event) => setDraft({ ...draft, header: event.target.value })} /></label><div className="approvalSubmissionNote"><strong>Submission status</strong><span>{draft.review_comment ? "Returned for correction" : "Pending Approval"}</span><small>New and edited records are reviewed before publication.</small></div></div>
          {draft.review_comment ? <p className="approvalReturnComment"><strong>Correction requested:</strong> {draft.review_comment}</p> : null}
          {kind === "program" ? (
            <div className="adminField adminDomainField">
              <span>Program Domains <b>*</b></span>
              <details className="adminMultiSelect">
                <summary>{draft.domains?.length ? draft.domains.join(", ") : "Select one or more domains"}</summary>
                <div className="adminMultiSelectMenu">
                  {programDomainOptions.map((domain) => (
                    <label key={domain}>
                      <input
                        checked={draft.domains?.includes(domain) ?? false}
                        onChange={(event) => setDraft((current) => ({
                          ...current,
                          domains: event.target.checked
                            ? [...(current.domains ?? []), domain]
                            : (current.domains ?? []).filter((selected) => selected !== domain),
                        }))}
                        type="checkbox"
                      />
                      {domain}
                    </label>
                  ))}
                </div>
              </details>
              <small>Select every fixed GNSRL domain connected to this program.</small>
            </div>
          ) : (
            <label className="publicationCategoryField">
              <AdminRequiredLabel>Library Category</AdminRequiredLabel>
              <select
                required
                value={draft.category_id ?? ""}
                onChange={(event) => setDraft({ ...draft, category_id: event.target.value ? Number(event.target.value) : null })}
              >
                <option value="">Select a category</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
              {!categories.length ? <small>Create a scholarly category in the Categories tab before adding a record.</small> : null}
            </label>
          )}
          {draft.workflow_status === "upcoming" ? <label>Scheduled date and time<input type="datetime-local" value={draft.scheduled_at || ""} onChange={(event) => setDraft({ ...draft, scheduled_at: event.target.value })} /></label> : null}
          {kind === "publication" ? <ScholarlyPublicationFields draft={draft} documentName={documentName} uploadStatus={documentStatus} onChange={setDraft} onDocument={(file) => void handleDocument(file)} token={token} uploading={uploadingDocument} /> : <>
            <label>Card image<input accept={adminImageAccept} type="file" onChange={(event) => void handleImage(event.target.files?.[0])} /><AdminMediaGuidance /></label>
            {draft.image_url ? <LoadingImage src={draft.image_url} alt="Upload preview" /> : null}
            <ManagedContentImportPanel documentName={documentName} documentUrl={draft.document_url} onDocument={(file) => void handleDocument(file)} uploading={uploadingDocument} uploadStatus={documentStatus} />
            <AdminRichTextEditor label="Card summary" minHeight={90} value={draft.description} onChange={(description) => setDraft({ ...draft, description })} />
            <AdminRichTextEditor label="Full page content" value={draft.content} onChange={(content) => setDraft({ ...draft, content })} />
          </>}
          <label>{kind === "publication" && draft.publication_mode === "external" ? <AdminRequiredLabel>External DOI or source link</AdminRequiredLabel> : kind === "publication" ? "External source link (optional)" : "External program link (optional)"}<input placeholder="https://" required={kind === "publication" && draft.publication_mode === "external"} type="url" value={draft.external_url} onChange={(event) => setDraft({ ...draft, external_url: event.target.value })} /></label>
          <label className="adminToggle"><input checked={draft.workflow_status === "live" || draft.workflow_status === "record"} disabled type="checkbox" />{draft.workflow_status === "non_searchable" ? "Admin only and excluded from website search" : draft.workflow_status === "record" ? "Available in website search only" : draft.workflow_status === "live" ? "Displayed OnScreen and available in website search" : "Public visibility begins after workflow placement"}</label>
          <button disabled={uploading || uploadingDocument} type="submit">{uploadingDocument ? "Importing document…" : uploading ? "Uploading image…" : editingId ? `Resubmit ${label} for Approval` : `Submit ${label} for Approval`}</button>
          {message ? <small className="adminNotice">{message}</small> : null}
        </form>
      ) : activeTab === "categories" && kind === "publication" ? (
        <PublicationCategoriesPanel categories={categories} onReload={loadCategories} token={token} />
      ) : (
          <div className={`adminDataTable contentAdminTable ${kind === "publication" ? "libraryAdminTable" : ""}`}>
          <div className="adminDataHeader"><span>{kind === "publication" ? "Type" : "Image"}</span><span>Title</span><span>Status</span><span>{kind === "publication" ? "Published" : "Schedule"}</span><span>Search</span>{kind === "publication" ? <span>Public display</span> : null}<span>Actions</span></div>
          {activeTab === "published" && kind === "program" ? <div className="contentPlacementGroupHeader"><strong>OnScreen</strong><span>{tabCounts.onScreen}/8</span></div> : null}
          {activeTab === "published" && kind === "publication" ? publicationShowcaseGroups.map((group) => <Fragment key={group.value}><div className="contentPlacementGroupHeader"><strong>{group.label}</strong><span>{group.entries.length}{group.capacity ? `/${group.capacity}` : ` · ${group.visibleLimit} visible`}</span></div>{group.entries.map((entry, index) => renderEntryRow(entry, index))}</Fragment>) : null}
        {primaryEntries.map((entry, index) => renderEntryRow(entry, index))}
          {activeTab === "published" ? <div className="contentPlacementGroupHeader"><strong>Search List</strong><span>{tabCounts.searchable}</span></div> : null}
        {activeTab === "published" ? searchableEntries.map((entry) => renderEntryRow(entry)) : null}
          {!visibleEntries.length ? <p className="adminEmpty">No {label.toLowerCase()}s in this view.</p> : null}
        </div>
      )}
      {message && activeTab !== "add" ? <p className="adminNotice" role="status">{message}</p> : null}
    </section>
  );
};
