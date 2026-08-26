"use client";

import { FormEvent, useEffect, useState } from "react";
import { getAdminResource, updateAdminResource } from "../api";
import type { MembershipIdSetting } from "../types";

type MembershipIdPanelProps = { token: string };

export const MembershipIdPanel = ({ token }: MembershipIdPanelProps) => {
  const [setting, setSetting] = useState<MembershipIdSetting | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    getAdminResource<MembershipIdSetting>("/admin/membership-id", token).then(setSetting).catch((error) => setMessage(error.message));
  }, [token]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!setting) return;
    const saved = await updateAdminResource<MembershipIdSetting, MembershipIdSetting>("/admin/membership-id", token, setting);
    setSetting(saved);
    setMessage("Membership ID format saved.");
  };

  if (!setting) return <section className="adminPanel"><p>{message || "Loading…"}</p></section>;
  const fullYear = String(new Date().getFullYear());
  const previewYear = setting.year_digits === 2 ? fullYear.slice(-2) : fullYear;
  const preview = [setting.prefix, setting.include_year ? previewYear : "", String(setting.next_number).padStart(setting.digits, "0")].filter(Boolean).join(setting.separator);

  return (
    <section className="adminPanel">
      <div className="adminPanelHeading"><div><span>MEMBERSHIP</span><h1>Membership ID Setup</h1></div><p>Configure how IDs are issued after approval.</p></div>
      <form className="adminSettingsForm membershipIdCompactForm" onSubmit={handleSubmit}>
        <label>Prefix<input value={setting.prefix} onChange={(event) => setSetting({ ...setting, prefix: event.target.value })} /></label>
        <label>Separator<input maxLength={3} value={setting.separator} onChange={(event) => setSetting({ ...setting, separator: event.target.value })} /></label>
        <label>Number of digits<input min={3} max={10} type="number" value={setting.digits} onChange={(event) => setSetting({ ...setting, digits: Number(event.target.value) })} /></label>
        <label>Next number<input min={1} type="number" value={setting.next_number} onChange={(event) => setSetting({ ...setting, next_number: Number(event.target.value) })} /></label>
        <label className="adminToggle"><input type="checkbox" checked={setting.include_year} onChange={(event) => setSetting({ ...setting, include_year: event.target.checked })} />Include membership start year</label>
        {setting.include_year && <label>Year format<select value={setting.year_digits} onChange={(event) => setSetting({ ...setting, year_digits: Number(event.target.value) })}><option value={4}>2026</option><option value={2}>26</option></select></label>}
        <div className="membershipPreview">Next ID: <strong>{preview}</strong></div>
        <button type="submit">Save ID Format</button>{message && <small className="adminNotice">{message}</small>}
      </form>
    </section>
  );
};
