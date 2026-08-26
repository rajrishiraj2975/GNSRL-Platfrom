"use client";

import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Italic, List, ListOrdered, Underline } from "lucide-react";
import { useEffect, useRef } from "react";

type AdminRichTextEditorProps = { label: string; value: string; onChange: (value: string) => void; minHeight?: number };

export const AdminRichTextEditor = ({ label, value, onChange, minHeight = 140 }: AdminRichTextEditorProps) => {
  const editor = useRef<HTMLDivElement>(null);
  useEffect(() => { if (editor.current && editor.current.innerHTML !== value) editor.current.innerHTML = value; }, [value]);
  const command = (name: string, value?: string) => {
    editor.current?.focus();
    document.execCommand(name, false, value);
    if (editor.current) onChange(editor.current.innerHTML);
  };
  const actions = [
    ["bold", "Bold", Bold], ["italic", "Italic", Italic], ["underline", "Underline", Underline],
    ["justifyLeft", "Align left", AlignLeft], ["justifyCenter", "Align center", AlignCenter],
    ["justifyRight", "Align right", AlignRight], ["justifyFull", "Justify", AlignJustify],
    ["insertUnorderedList", "Bulleted list", List], ["insertOrderedList", "Numbered list", ListOrdered],
  ] as const;
  const blocks = [["P", "Paragraph", "p"], ["H1", "Main section", "h1"], ["H2", "Subsection", "h2"], ["H3", "Nested subsection", "h3"]] as const;

  return <div className="adminRichTextField"><span>{label}</span><div className="adminRichTextToolbar" aria-label={`${label} formatting`}>{blocks.map(([text, title, tag]) => <button aria-label={title} className="adminRichTextBlockButton" key={tag} onMouseDown={(event) => { event.preventDefault(); command("formatBlock", tag); }} title={title} type="button">{text}</button>)}{actions.map(([name, title, Icon]) => <button aria-label={title} key={name} onMouseDown={(event) => { event.preventDefault(); command(name); }} title={title} type="button"><Icon /></button>)}</div><div aria-label={label} aria-multiline="true" className="adminRichTextSurface" contentEditable ref={editor} role="textbox" onInput={(event) => onChange(event.currentTarget.innerHTML)} style={{ minHeight }} suppressContentEditableWarning tabIndex={0} /></div>;
};
