"use client";

import { RefreshCw, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { deleteAdminResource, getAdminResource } from "../api";
import type { AuditLogResponse } from "../types";

type AuditLogPanelProps = { token: string };
const localFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" });
const localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "PC local time";

const utcDate = (value: string) => {
  if (!value) return null;
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const zoned = /(?:Z|[+-]\d{2}:?\d{2})$/.test(normalized) ? normalized : `${normalized}Z`;
  const date = new Date(zoned);
  return Number.isNaN(date.getTime()) ? null : date;
};

const localDateTime = (value: string) => {
  const date = utcDate(value);
  return date ? localFormatter.format(date) : "—";
};

export const AuditLogPanel = ({ token }: AuditLogPanelProps) => {
  const [data, setData] = useState<AuditLogResponse>({ items: [], total: 0, delete_locked: false, delete_locked_until: "" });
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await getAdminResource<AuditLogResponse>("/admin/audit-logs", token));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Audit records could not be loaded");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    let active = true;
    void getAdminResource<AuditLogResponse>("/admin/audit-logs", token)
      .then((loaded) => { if (active) setData(loaded); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Audit records could not be loaded"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  const areas = useMemo(() => [...new Set(data.items.map((item) => item.area))].sort(), [data.items]);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return data.items.filter((item) => (area === "all" || item.area === area)
      && (!term || [item.actor_name, item.actor_email, item.action, item.area, item.summary]
        .some((value) => value.toLowerCase().includes(term))));
  }, [area, data.items, query]);

  const removeOne = async (id: number) => {
    if (!window.confirm(`Delete audit record #${id}?\n\nBefore deletion, the system will preserve an immutable ZIP archive and must deliver the ZIP attachment or protected download link to every active Super Admin. The deletion itself will remain in the Audit Log.`)) return;
    setError("");
    try {
      await deleteAdminResource(`/admin/audit-logs/${id}`, token);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The audit record could not be deleted");
    }
  };

  const clearAll = async () => {
    if (!window.confirm("Delete all current audit records?\n\nBefore deletion, the system will preserve an immutable ZIP archive and must deliver the ZIP attachment or protected download link to every active Super Admin. A deletion record will remain, and further Audit deletion will be locked for 3 days.")) return;
    setError("");
    try {
      await deleteAdminResource("/admin/audit-logs", token);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The Audit Log could not be cleared");
    }
  };

  const lockedUntil = data.delete_locked ? localDateTime(data.delete_locked_until) : "";

  return (
    <section className="adminPanel auditLogPanel">
      <div className="adminPanelHeading auditLogHeading">
        <div><span>SUPER ADMIN</span><h1>Audit Log</h1></div>
        <p>Admin changes are system-stamped and shown in this PC&apos;s time zone: <strong>{localTimeZone}</strong>. Audit deletion cannot bypass protected archive delivery.</p>
      </div>
      <p className="auditLockNotice">Before any deletion, an immutable ZIP archive is preserved and the attachment or protected download link must be delivered to every active Super Admin. The deletion action is recorded separately.</p>
      <div className="auditLogToolbar">
        <label className="auditSearch"><Search aria-hidden="true" /><input aria-label="Search Audit Log" onChange={(event) => setQuery(event.target.value)} placeholder="Search administrator or action" type="search" value={query} /></label>
        <label><span>Area</span><select onChange={(event) => setArea(event.target.value)} value={area}><option value="all">All areas</option>{areas.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <button className="secondary auditRefresh" disabled={loading} onClick={() => void load()} type="button"><RefreshCw aria-hidden="true" />Refresh</button>
        <button className="danger auditClear" disabled={data.delete_locked || !data.items.length} onClick={() => void clearAll()} title="Preserve ZIP archive, notify every active Super Admin, then clear" type="button"><Trash2 aria-hidden="true" />Clear All</button>
      </div>
      {data.delete_locked ? <p className="auditLockNotice">Deletion is locked until <strong>{lockedUntil}</strong> ({localTimeZone}). Records continue to be added normally.</p> : null}
      <div className="auditLogSummary"><span>{visible.length} shown</span><span>{data.total} total {data.total > data.items.length ? `(latest ${data.items.length} loaded)` : ""}</span></div>
      <div className="auditLogTable" role="table" aria-label="Admin Audit Log">
        <div className="auditLogRow auditLogHeader" role="row"><span role="columnheader">Date &amp; Time</span><span role="columnheader">Administrator</span><span role="columnheader">Action</span><span role="columnheader">Area</span><span role="columnheader">Details</span><span role="columnheader">Delete</span></div>
        {visible.map((item) => (
          <article className="auditLogRow" key={item.id} role="row">
            <time dateTime={item.created_at} role="cell">{localDateTime(item.created_at)}</time>
            <strong role="cell">{item.actor_name}<small>{item.actor_email}</small></strong>
            <span className="auditAction" role="cell">{item.action}</span>
            <span role="cell">{item.area}</span>
            <p role="cell">{item.summary}</p>
            <div className="auditDeleteCell" role="cell"><button aria-label={`Archive and delete audit record ${item.id}`} disabled={data.delete_locked} onClick={() => void removeOne(item.id)} title={data.delete_locked ? `Deletion locked until ${lockedUntil}` : "Preserve ZIP archive, notify every active Super Admin, then delete"} type="button"><Trash2 aria-hidden="true" /></button></div>
          </article>
        ))}
        {!loading && !visible.length ? <p className="adminEmpty">No audit records match this view.</p> : null}
        {loading ? <p className="adminEmpty">Loading audit records…</p> : null}
      </div>
      {error ? <p className="adminError">{error}</p> : null}
    </section>
  );
};
