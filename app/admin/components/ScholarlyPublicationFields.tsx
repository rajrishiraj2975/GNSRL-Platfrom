"use client";

import { FileText, UploadCloud } from "lucide-react";
import type { ContentDraft } from "../types";
import { AdminRichTextEditor } from "./AdminRichTextEditor";
import { AdminRequiredLabel } from "./AdminRequiredMark";

type Props = {
  draft: ContentDraft;
  documentName: string;
  uploading: boolean;
  uploadStatus: string;
  onChange: (draft: ContentDraft) => void;
  onDocument: (file?: File) => void;
};

export const ScholarlyPublicationFields = ({ draft, documentName, uploading, uploadStatus, onChange, onDocument }: Props) => {
  const set = <Key extends keyof ContentDraft>(key: Key, value: ContentDraft[Key]) => onChange({ ...draft, [key]: value });
  return <div className="scholarlyAdminFields">
    <div className="scholarlyModeChooser" aria-label="Library record source">
      <button className={(draft.publication_mode || "hosted") === "hosted" ? "active" : ""} onClick={() => set("publication_mode", "hosted")} type="button"><UploadCloud />GNSRL Hosted Record<small>Retain a Word manuscript and publish the full scholarly record.</small></button>
      <button className={draft.publication_mode === "external" ? "active" : ""} onClick={() => set("publication_mode", "external")} type="button"><FileText />External Scholarly Record<small>Publish metadata and direct readers to the trusted source.</small></button>
    </div>
    {(draft.publication_mode || "hosted") === "hosted" ? <label className="scholarlyDocumentUpload"><AdminRequiredLabel>Original Word manuscript</AdminRequiredLabel><input accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => onDocument(event.target.files?.[0])} type="file" /><small>DOCX only, maximum 20 MB. The original file is retained with the permanent record.</small>{uploading ? <strong>Uploading and importing manuscript…</strong> : draft.document_url ? <a href={draft.document_url} rel="noreferrer" target="_blank">{documentName || "Open retained manuscript"}</a> : null}{uploadStatus ? <span className="scholarlyUploadStatus" role="status">{uploadStatus}</span> : null}</label> : null}
    <div className="contentEditorColumns scholarlyMetadataGrid">
      <label><AdminRequiredLabel>Authors</AdminRequiredLabel><input required value={draft.author_name || ""} onChange={(event) => set("author_name", event.target.value)} placeholder="Full author list in publication order" /></label>
      <label>Published date<input type="date" value={draft.published_at || ""} onChange={(event) => set("published_at", event.target.value)} /></label>
      <label>DOI<input value={draft.doi || ""} onChange={(event) => set("doi", event.target.value)} placeholder="10.xxxx/xxxxx" /></label>
      <label>Journal or series<input value={draft.journal_title || ""} onChange={(event) => set("journal_title", event.target.value)} /></label>
    </div>
    {(draft.publication_mode || "hosted") === "hosted" ? (
      <section className="scholarlyExtractionPreview" aria-label="Imported manuscript preview">
        <div className="scholarlyExtractionHeading"><div><span>DOCX EXTRACTION PREVIEW</span><h3>One manuscript, one preserved scholarly record</h3></div><p>Abstract, keywords, body, references, figures and tables below are generated from the retained Word manuscript.</p></div>
        <div className="scholarlyExtractionFacts"><span><b>{(draft.keywords || []).length}</b> keywords</span><span><b>{draft.description ? "Yes" : "No"}</b> abstract</span><span><b>{draft.references_html ? "Yes" : "No"}</b> references</span></div>
        <details open><summary>Abstract and keywords</summary><div className="scholarlyImportedPreview managedRichText" dangerouslySetInnerHTML={{ __html: draft.description || "<p>Upload a DOCX to extract the abstract.</p>" }} />{draft.keywords?.length ? <div className="scholarlyKeywordPreview">{draft.keywords.map((keyword) => <span key={keyword}>{keyword}</span>)}</div> : null}</details>
        <details><summary>Full manuscript, figures and tables</summary><div className="scholarlyImportedPreview scholarlyManagedContent managedRichText" dangerouslySetInnerHTML={{ __html: draft.content || "<p>Upload a DOCX to preview the manuscript.</p>" }} /></details>
        <details><summary>References</summary><div className="scholarlyImportedPreview managedRichText" dangerouslySetInnerHTML={{ __html: draft.references_html || "<p>Upload a DOCX to extract references.</p>" }} /></details>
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
        <label>Affiliations<textarea value={draft.affiliations || ""} onChange={(event) => set("affiliations", event.target.value)} placeholder="One affiliation per line" /></label>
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
