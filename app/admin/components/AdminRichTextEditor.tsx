"use client";

import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, ClipboardCopy, ClipboardPaste,
  Eraser, IndentDecrease, IndentIncrease, Italic, Link2, List, ListOrdered,
  Minus, Quote, Redo2, Strikethrough, Subscript, Superscript, Underline,
  Undo2, Unlink2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { managedQaHtml, managedRichHtml } from "../../data/richText";

type EditorMode = "standard" | "qa";
type AdminRichTextEditorProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  minHeight?: number;
  mode?: EditorMode;
  helperText?: string;
};

const escapeHtml = (value: string) => value
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;");

const plainTextHtml = (value: string) => value
  .split(/\n\s*\n/)
  .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`)
  .join("");

const ToolbarButton = ({ title, Icon, onAction, onRemember }: {
  title: string;
  Icon: typeof Bold;
  onAction: () => void;
  onRemember: () => void;
}) => <button aria-label={title} onMouseDown={(event) => {
  event.preventDefault();
  onRemember();
  onAction();
}} title={title} type="button"><Icon aria-hidden="true" /></button>;

export const AdminRichTextEditor = ({
  label,
  value,
  onChange,
  minHeight = 140,
  mode = "standard",
  helperText,
}: AdminRichTextEditorProps) => {
  const editor = useRef<HTMLDivElement>(null);
  const selection = useRef<Range | null>(null);
  const lastEmittedValue = useRef<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!editor.current) return;
    if (lastEmittedValue.current === value) {
      lastEmittedValue.current = null;
      return;
    }
    const cleaned = mode === "qa" ? managedQaHtml(value) : managedRichHtml(value);
    if (editor.current.innerHTML !== cleaned) editor.current.innerHTML = cleaned;
  }, [mode, value]);

  const emitValue = (nextValue: string) => {
    lastEmittedValue.current = nextValue;
    onChange(nextValue);
  };

  const rememberSelection = () => {
    const currentSelection = window.getSelection();
    if (!currentSelection?.rangeCount || !editor.current) return;
    const range = currentSelection.getRangeAt(0);
    if (editor.current.contains(range.commonAncestorContainer)) selection.current = range.cloneRange();
  };

  const restoreSelection = () => {
    editor.current?.focus();
    if (!selection.current) return;
    const currentSelection = window.getSelection();
    currentSelection?.removeAllRanges();
    currentSelection?.addRange(selection.current);
  };

  const updateValue = () => {
    if (!editor.current) return;
    rememberSelection();
    emitValue(editor.current.innerHTML);
  };

  const command = (name: string, commandValue?: string) => {
    restoreSelection();
    document.execCommand(name, false, commandValue);
    updateValue();
  };

  const cleanCurrentValue = () => {
    if (!editor.current) return;
    const cleaned = mode === "qa" ? managedQaHtml(editor.current.innerHTML) : managedRichHtml(editor.current.innerHTML);
    editor.current.innerHTML = cleaned;
    emitValue(cleaned);
  };

  const insertCleanHtml = (html: string, fallbackText: string) => {
    const cleaned = html
      ? mode === "qa" ? managedQaHtml(html) : managedRichHtml(html)
      : plainTextHtml(fallbackText);
    command("insertHTML", cleaned);
    setNotice("Pasted content was matched to GNSRL formatting.");
  };

  const pasteAsText = async () => {
    restoreSelection();
    try {
      const text = await navigator.clipboard.readText();
      command("insertHTML", plainTextHtml(text));
      setNotice("Pasted without source formatting.");
    } catch {
      setNotice("Clipboard access was blocked. Use Ctrl/Cmd + Shift + V to paste as text.");
    }
  };

  const copySelection = () => {
    restoreSelection();
    document.execCommand("copy");
    setNotice("Selection copied.");
  };

  const createLink = () => {
    const href = window.prompt("Enter an HTTPS or website-relative link");
    if (!href) return;
    if (!/^(https?:\/\/|\/)/i.test(href)) {
      setNotice("Use a complete HTTPS link or a link beginning with /.");
      return;
    }
    command("createLink", href);
  };

  const insertQaTemplate = () => {
    command("insertHTML", "<h2>Enter the question</h2><p>Enter the answer</p>");
    setNotice("Question and answer structure added.");
  };

  return <div className="adminRichTextField">
    <span>{label}</span>
    <div className="adminRichTextToolbar" aria-label={`${label} formatting`}>
      <div className="adminRichTextToolbarGroup adminRichTextSelectGroup">
        <select aria-label="Text style" defaultValue="p" onMouseDown={rememberSelection} onChange={(event) => command("formatBlock", event.target.value)}>
          <option value="p">Paragraph</option>
          <option value="h2">Question / section</option>
          <option value="h3">Subheading</option>
          {mode === "standard" ? <option value="h4">Minor heading</option> : null}
          <option value="blockquote">Quote</option>
        </select>
      </div>
      <div className="adminRichTextToolbarGroup">
        <ToolbarButton Icon={Bold} onAction={() => command("bold")} onRemember={rememberSelection} title="Bold" />
        <ToolbarButton Icon={Italic} onAction={() => command("italic")} onRemember={rememberSelection} title="Italic" />
        <ToolbarButton Icon={Underline} onAction={() => command("underline")} onRemember={rememberSelection} title="Underline" />
        <ToolbarButton Icon={Strikethrough} onAction={() => command("strikeThrough")} onRemember={rememberSelection} title="Strikethrough" />
        <ToolbarButton Icon={Superscript} onAction={() => command("superscript")} onRemember={rememberSelection} title="Superscript" />
        <ToolbarButton Icon={Subscript} onAction={() => command("subscript")} onRemember={rememberSelection} title="Subscript" />
      </div>
      {mode === "standard" ? <div className="adminRichTextToolbarGroup">
        <ToolbarButton Icon={AlignLeft} onAction={() => command("justifyLeft")} onRemember={rememberSelection} title="Align left" />
        <ToolbarButton Icon={AlignCenter} onAction={() => command("justifyCenter")} onRemember={rememberSelection} title="Align centre" />
        <ToolbarButton Icon={AlignRight} onAction={() => command("justifyRight")} onRemember={rememberSelection} title="Align right" />
        <ToolbarButton Icon={AlignJustify} onAction={() => command("justifyFull")} onRemember={rememberSelection} title="Justify" />
      </div> : null}
      <div className="adminRichTextToolbarGroup">
        <ToolbarButton Icon={List} onAction={() => command("insertUnorderedList")} onRemember={rememberSelection} title="Bulleted list" />
        <ToolbarButton Icon={ListOrdered} onAction={() => command("insertOrderedList")} onRemember={rememberSelection} title="Numbered list" />
        <ToolbarButton Icon={IndentDecrease} onAction={() => command("outdent")} onRemember={rememberSelection} title="Decrease indent" />
        <ToolbarButton Icon={IndentIncrease} onAction={() => command("indent")} onRemember={rememberSelection} title="Increase indent" />
        <ToolbarButton Icon={Quote} onAction={() => command("formatBlock", "blockquote")} onRemember={rememberSelection} title="Quote" />
      </div>
      <div className="adminRichTextToolbarGroup">
        <ToolbarButton Icon={Link2} onAction={createLink} onRemember={rememberSelection} title="Add link" />
        <ToolbarButton Icon={Unlink2} onAction={() => command("unlink")} onRemember={rememberSelection} title="Remove link" />
        <ToolbarButton Icon={Minus} onAction={() => command("insertHorizontalRule")} onRemember={rememberSelection} title="Divider" />
      </div>
      <div className="adminRichTextToolbarGroup">
        <ToolbarButton Icon={ClipboardCopy} onAction={copySelection} onRemember={rememberSelection} title="Copy" />
        <ToolbarButton Icon={ClipboardPaste} onAction={() => { void pasteAsText(); }} onRemember={rememberSelection} title="Paste as text" />
        <ToolbarButton Icon={Eraser} onAction={() => command("removeFormat")} onRemember={rememberSelection} title="Clear formatting" />
        <ToolbarButton Icon={Undo2} onAction={() => command("undo")} onRemember={rememberSelection} title="Undo" />
        <ToolbarButton Icon={Redo2} onAction={() => command("redo")} onRemember={rememberSelection} title="Redo" />
      </div>
      {mode === "qa" ? <div className="adminRichTextToolbarGroup"><button className="adminRichTextQaButton" onMouseDown={(event) => { event.preventDefault(); rememberSelection(); insertQaTemplate(); }} type="button">+ Q&amp;A</button></div> : null}
    </div>
    <div
      aria-label={label}
      aria-multiline="true"
      className="adminRichTextSurface managedRichText"
      contentEditable
      ref={editor}
      role="textbox"
      onBlur={cleanCurrentValue}
      onInput={updateValue}
      onKeyUp={rememberSelection}
      onMouseUp={rememberSelection}
      onPaste={(event) => {
        event.preventDefault();
        insertCleanHtml(event.clipboardData.getData("text/html"), event.clipboardData.getData("text/plain"));
      }}
      style={{ minHeight }}
      suppressContentEditableWarning
      tabIndex={0}
    />
    <div className="adminRichTextHelper"><small>{helperText || "Pasted content keeps its meaning, links and structure while GNSRL fonts, sizes and colours remain locked."}</small>{notice ? <small aria-live="polite" className="adminRichTextNotice">{notice}</small> : null}</div>
  </div>;
};
