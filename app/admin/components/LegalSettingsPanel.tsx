"use client";

import { useCallback, useEffect, useState } from "react";
import { getAdminResource, updateAdminResource } from "../api";
import type { LegalHistoryEntry, LegalPageSetting } from "../types";
import { AdminRichTextEditor } from "./AdminRichTextEditor";

type Props = { token: string };
export const LegalSettingsPanel = ({ token }: Props) => {
  const [pages, setPages] = useState<LegalPageSetting[]>([]);
  const [history, setHistory] = useState<LegalHistoryEntry[]>([]);
  const [active, setActive] = useState("history");
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    const [loadedPages, loadedHistory] = await Promise.all([getAdminResource<LegalPageSetting[]>("/admin/legal", token), getAdminResource<LegalHistoryEntry[]>("/admin/legal-history", token)]);
    setPages(loadedPages); setHistory(loadedHistory); setActive((current) => current === "history" && loadedPages.length ? loadedPages[0].slug : current);
  }, [token]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  const updatePage = (slug: string, changes: Partial<LegalPageSetting>) => setPages((current) => current.map((page) => page.slug === slug ? { ...page, ...changes } : page));
  const save = async (page: LegalPageSetting) => {
    try { const saved = await updateAdminResource<LegalPageSetting, LegalPageSetting>(`/admin/legal/${page.slug}`, token, page); updatePage(page.slug, saved); setMessage(`${page.title} saved and added to history.`); await load(); setActive(page.slug); } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to save legal page"); }
  };
  const selected = pages.find((page) => page.slug === active);
  return <section className="adminPanel legalTabsPanel"><div className="adminPanelHeading"><div><span>LEGAL</span><h1>Legal pages</h1></div><p>Each category has a dedicated workspace. Every saved revision is preserved in tracking history.</p></div><div className="adminSubTabs">{pages.map((page) => <button className={active === page.slug ? "active" : ""} key={page.slug} onClick={() => setActive(page.slug)} type="button">{page.title}</button>)}<button className={active === "history" ? "active" : ""} onClick={() => setActive("history")} type="button">History</button></div>{selected ? <article className="legalTabbedEditor"><div className="legalEditorHeader"><h2>{selected.title}</h2><label className="adminToggle"><input checked={selected.is_visible} onChange={(event) => updatePage(selected.slug, { is_visible: event.target.checked })} type="checkbox" />Visible</label></div><label>Page title<input value={selected.title} onChange={(event) => updatePage(selected.slug, { title: event.target.value })} /></label><AdminRichTextEditor label="Policy content" minHeight={180} value={selected.content} onChange={(content) => updatePage(selected.slug, { content })} /><small className="adminFixedFormatNote">Font family and size follow the website standard. Formatting is limited to the controls above.</small><button onClick={() => void save(selected)} type="button">Save {selected.title}</button></article> : <div className="legalHistoryTable"><div><strong>Category</strong><strong>Title</strong><strong>Changed</strong><strong>Changed by</strong><strong>Visibility</strong></div>{history.map((entry) => <article key={entry.id}><span>{entry.slug}</span><strong>{entry.title}</strong><span>{entry.changed_at}</span><span>{entry.changed_by_name}</span><i>{entry.is_visible ? "Visible" : "Hidden"}</i></article>)}{!history.length ? <p className="adminEmpty">History begins when the first legal change is saved.</p> : null}</div>}{message ? <div className="adminNotice">{message}</div> : null}</section>;
};
