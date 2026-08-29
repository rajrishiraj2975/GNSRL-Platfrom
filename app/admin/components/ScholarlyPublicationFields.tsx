"use client";

import { FileText, UploadCloud } from "lucide-react";
import type { ContentDraft } from "../types";
import { AdminRichTextEditor } from "./AdminRichTextEditor";
import { ManagedContentImportPanel } from "./ManagedContentImportPanel";
import { PublicationAuthorsEditor } from "./PublicationAuthorsEditor";

type Props = {
  draft: ContentDraft;
  documentName: string;
  uploading: boolean;
  uploadStatus: string;
  token: string;
  onChange: (draft: ContentDraft) => void;
  onDocument: (file?: File) => void;
};

export const ScholarlyPublicationFields = ({ draft, documentName, uploading, uploadStatus, token, onChange, onDocument }: Props) => {
  const set = <Key extends keyof ContentDraft>(key: Key, value: ContentDraft[Key]) => onChange({ ...draft, [key]: value });
  return <div className="scholarlyAdminFields">
    <div className="scholarlyModeChooser" aria-label="Library record source">
      <button className={(draft.publication_mode || "hosted") === "hosted" ? "active" : ""} onClick={() => set("publication_mode", "hosted")} type="button"><UploadCloud />GNSRL Hosted Record<small>Retain a Word manuscript and publish the full scholarly record.</small></button>
      <button className={draft.publication_mode === "external" ? "active" : ""} onClick={() => set("publication_mode", "external")} type="button"><FileText />External Scholarly Record<small>Publish metadata and direct readers to the trusted source.</small></button>
    </div>
    {(draft.publication_mode || "hosted") === "hosted" ? <ManagedContentImportPanel documentName={documentName} documentUrl={draft.document_url} label="Original Word manuscript" onDocument={onDocument} required uploading={uploading} uploadStatus={uploadStatus} /> : null}
    <PublicationAuthorsEditor authors={draft.publication_authors || []} onChange={(authors) => set("publication_authors", authors)} token={token} />
    <div className="contentEditorColumns scholarlyMetadataGrid">
      <label>Published date<input type="date" value={draft.published_at || ""} onChange={(event) => set("published_at", event.target.value)} /></label>
      <label>DOI<input value={draft.doi || ""} onChange={(event) => set("doi", event.target.value)} placeholder="10.xxxx/xxxxx" /></label>
      <label>Journal or series<input value={draft.journal_title || ""} onChange={(event) => set("journal_title", event.target.value)} /></label>
    </div>
    {(draft.publication_mode || "hosted") === "hosted" ? (
      <section className="scholarlyExtractionPreview" aria-label="Imported manuscript preview">
        <div className="scholarlyExtractionHeading"><div><span>DOC EXTRACTION PREVIEW</span><h3>One manuscript, one preserved scholarly record</h3></div><p>Only content present in the retained Word manuscript is shown. Missing sections remain empty. References are read only from a References, Bibliography or Works Cited section.</p></div>
        <div className="scholarlyExtractionFacts"><span><b>{(draft.keywords || []).length}</b> keywords</span><span><b>{draft.description ? "Yes" : "No"}</b> abstract</span><span><b>{draft.references_html ? "Yes" : "No"}</b> references</span></div>
        <details open><summary>Abstract and keywords</summary><div className="scholarlyImportedPreview managedRichText" dangerouslySetInnerHTML={{ __html: draft.description || "" }} />{draft.keywords?.length ? <div className="scholarlyKeywordPreview">{draft.keywords.map((keyword) => <span key={keyword}>{keyword}</span>)}</div> : null}</details>
        <details><summary>Full manuscript, figures and tables</summary><div className="scholarlyImportedPreview scholarlyManagedContent managedRichText" dangerouslySetInnerHTML={{ __html: draft.content || "" }} /></details>
        <details><summary>References</summary><div className="scholarlyImportedPreview managedRichText" dangerouslySetInnerHTML={{ __html: draft.references_html || "" }} /></details>
      </section>
    ) : <><label>Keywords<input value={(draft.keywords || []).join(", ")} onChange={(event) => set("keywords", event.target.value.split(",").map((value) => value.trim()).filter(Boolean))} placeholder="EEG, seizure prediction, machine learning" /></label><AdminRichTextEditor label="Abstract" minHeight={130} value={draft.description} onChange={(description) => set("description", description)} /></>}
    <details className="scholarlyOptionalDetails">
      <summary>Additional metadata and page refinements</summary>
      <div className="scholarlyOptionalBody">
        <div className="contentEditorColumns scholarlyMetadataGrid">
          <label>Volume<input value={draft.volume || ""} onChange={(event) => set("volume", event.target.value)} /></label>
          <label>Issue<input value={draft.issue || ""} onChange={(event) => set("issue", event.target.value)} /></label>
          <label>Pages or article number<input value={draft.page_range || ""} onChange={(event) => set("page_range", event.target.value)} /></label>
          <label>Licence<input value={draft.license_label || ""} onChange={(event) => set("license_label", event.target.value)} placeholder="For example: CC BY 4.0" /></label>
        </div>
        <label>Recommended citation<textarea value={draft.citation_text || ""} onChange={(event) => set("citation_text", event.target.value)} /></label>
        {draft.publication_mode === "external" ? <><AdminRichTextEditor label="Full scholarly content" minHeight={360} value={draft.content} onChange={(content) => set("content", content)} /><AdminRichTextEditor label="References" minHeight={180} value={draft.references_html || ""} onChange={(value) => set("references_html", value)} /></> : null}
        <div className="contentEditorColumns scholarlyStatements">
          <label>Data availability<textarea value={draft.data_availability || ""} onChange={(event) => set("data_availability", event.target.value)} /></label>
          <label>Ethics statement<textarea value={draft.ethics_statement || ""} onChange={(event) => set("ethics_statement", event.target.value)} /></label>
          <label>Author contributions<textarea value={draft.author_contributions || ""} onChange={(event) => set("author_contributions", event.target.value)} /></label>
          <label>Funding<textarea value={draft.funding_statement || ""} onChange={(event) => set("funding_statement", event.target.value)} /></label>
          <label>Conflict of interest<textarea value={draft.conflict_statement || ""} onChange={(event) => set("conflict_statement", event.target.value)} /></label>
          <label>Acknowledgements<textarea value={draft.acknowledgements || ""} onChange={(event) => set("acknowledgements", event.target.value)} /></label>
        </div>
      </div>
    </details>
  </div>;
};
