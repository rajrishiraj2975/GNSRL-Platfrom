"use client";

import { ClipboardPaste, FileUp } from "lucide-react";
import { useId } from "react";
import { AdminRequiredLabel } from "./AdminRequiredMark";

type Props = {
  documentName: string;
  documentUrl?: string;
  label?: string;
  required?: boolean;
  uploading: boolean;
  uploadStatus: string;
  onDocument: (file?: File) => void;
};

export const ManagedContentImportPanel = ({
  documentName,
  documentUrl,
  label = "Word document with images or tables",
  required = false,
  uploading,
  uploadStatus,
  onDocument,
}: Props) => {
  const inputId = useId();
  return <section className="managedContentImportPanel" aria-label="Managed content intake">
    <div className="managedContentImportHeading">
      <span>STANDARD CONTENT INTAKE</span>
      <h3>Choose the route that matches the source</h3>
    </div>
    <div className="managedContentImportRoutes">
      <div><ClipboardPaste aria-hidden="true" /><strong>Text only</strong><small>Paste into the editor below. Source fonts, sizes and colours are removed automatically.</small></div>
      <div><FileUp aria-hidden="true" /><strong>Images or tables</strong><small>Upload the DOCX. Content order, safe links, figures and tables are retained responsively.</small></div>
    </div>
    <label className="managedDocumentUpload" htmlFor={inputId}>
      <span>{required ? <AdminRequiredLabel>{label}</AdminRequiredLabel> : label}</span>
      <input
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        disabled={uploading}
        id={inputId}
        onChange={(event) => {
          onDocument(event.target.files?.[0]);
          event.currentTarget.value = "";
        }}
        type="file"
      />
      <small>DOCX only, maximum 20 MB. Review the imported preview or editor before submission.</small>
      {uploading ? <strong>Uploading and standardising the document…</strong> : documentUrl ? <a href={documentUrl} rel="noreferrer" target="_blank">{documentName || "Open retained document"}</a> : null}
      {uploadStatus ? <span className="scholarlyUploadStatus" role="status">{uploadStatus}</span> : null}
    </label>
  </section>;
};
