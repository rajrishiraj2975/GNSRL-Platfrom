"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { createAdminResource, deleteAdminResource, getAdminResource, updateAdminResource } from "../api";
import type { InsightNewsSource } from "../types";
import { AdminRequiredLabel } from "./AdminRequiredMark";

type SourceDraft = Omit<InsightNewsSource, "id" | "last_fetched_at" | "last_error">;
type Props = { token: string; canManage: boolean };

const emptySource = (): SourceDraft => ({
  name: "", feed_url: "", website_url: "", category: "Research", is_active: true, fetch_interval_minutes: 240,
});

export const InsightNewsSourcesPanel = ({ token, canManage }: Props) => {
  const [sources, setSources] = useState<InsightNewsSource[]>([]);
  const [draft, setDraft] = useState<SourceDraft>(emptySource);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(() => getAdminResource<InsightNewsSource[]>("/admin/insight-news-sources", token)
    .then(setSources).catch((reason: Error) => setError(reason.message)), [token]);
  useEffect(() => { void load(); }, [load]);

  const save = async (event: FormEvent) => {
    event.preventDefault(); setMessage(""); setError("");
    try {
      if (editingId) await updateAdminResource<SourceDraft, InsightNewsSource>(`/admin/insight-news-sources/${editingId}`, token, draft);
      else await createAdminResource<SourceDraft, InsightNewsSource>("/admin/insight-news-sources", token, draft);
      setMessage(`News source ${editingId ? "updated" : "added"}. Imported articles will always wait for editorial approval.`);
      setDraft(emptySource()); setEditingId(null); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "News source could not be saved"); }
  };

  const edit = (source: InsightNewsSource) => {
    setEditingId(source.id);
    setDraft({ name: source.name, feed_url: source.feed_url, website_url: source.website_url, category: source.category, is_active: source.is_active, fetch_interval_minutes: source.fetch_interval_minutes });
    setMessage(""); setError("");
  };

  const deactivate = async (source: InsightNewsSource) => {
    if (!window.confirm(`Deactivate “${source.name}”? Existing reviewed news remains unchanged.`)) return;
    try {
      await deleteAdminResource(`/admin/insight-news-sources/${source.id}`, token);
      setMessage(`“${source.name}” deactivated.`); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "News source could not be deactivated"); }
  };

  return <div className="insightSourcesWorkspace">
    <div className="contentPlacementGroupHeader"><strong>Approved market-news sources</strong><span>{sources.filter((source) => source.is_active).length} active</span></div>
    <p className="adminNotice">Feeds create review candidates only. Nothing from an external source can appear on the website until an authorised publisher approves it.</p>
    {canManage ? <form className="contentEditor insightSourceEditor" onSubmit={save}>
      <div className="contentEditorHeading"><h2>{editingId ? "Edit source" : "Add source"}</h2>{editingId ? <button className="secondary" onClick={() => { setEditingId(null); setDraft(emptySource()); }} type="button">Cancel</button> : null}</div>
      <div className="contentEditorColumns"><label><AdminRequiredLabel>Source name</AdminRequiredLabel><input required value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label><label>Category<input value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} /></label></div>
      <label><AdminRequiredLabel>RSS or Atom feed URL</AdminRequiredLabel><input required type="url" value={draft.feed_url} onChange={(event) => setDraft({ ...draft, feed_url: event.target.value })} placeholder="https://publisher.example/feed.xml" /></label>
      <div className="contentEditorColumns"><label>Website URL<input type="url" value={draft.website_url} onChange={(event) => setDraft({ ...draft, website_url: event.target.value })} /></label><label>Check interval<select value={draft.fetch_interval_minutes} onChange={(event) => setDraft({ ...draft, fetch_interval_minutes: Number(event.target.value) })}><option value={60}>Hourly</option><option value={240}>Every 4 hours</option><option value={720}>Every 12 hours</option><option value={1440}>Daily</option></select></label></div>
      <label className="adminToggle"><input checked={draft.is_active} type="checkbox" onChange={(event) => setDraft({ ...draft, is_active: event.target.checked })} />Active source</label>
      <button type="submit">{editingId ? "Update Source" : "Add Source"}</button>
    </form> : null}
    <div className="insightSourceList">{sources.map((source) => <article key={source.id}><div><strong>{source.name}</strong><span>{source.category} · {source.is_active ? "Active" : "Inactive"}</span><small>{source.feed_url}</small>{source.last_error ? <small className="adminError">{source.last_error}</small> : null}</div>{canManage ? <div className="adminRowActions"><button onClick={() => edit(source)} type="button">Edit</button>{source.is_active ? <button className="dangerIconButton" onClick={() => void deactivate(source)} type="button">Deactivate</button> : null}</div> : null}</article>)}</div>
    {message || error ? <p className={error ? "adminError" : "adminNotice"} role="status">{error || message}</p> : null}
  </div>;
};
