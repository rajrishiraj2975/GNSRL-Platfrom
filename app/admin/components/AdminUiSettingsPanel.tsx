"use client";

import { useCallback, useEffect, useState } from "react";
import { getAdminResource, updateAdminResource } from "../api";
import type { AdminUiSettings } from "../types";

type AdminUiSettingsPanelProps = {
  token: string;
  onSettingsChange: (settings: AdminUiSettings) => void;
};

const defaults: AdminUiSettings = {
  password_reveal_seconds: 2,
  density: "compact",
  notifications_enabled: true,
};

export const AdminUiSettingsPanel = ({ token, onSettingsChange }: AdminUiSettingsPanelProps) => {
  const [settings, setSettings] = useState(defaults);
  const [message, setMessage] = useState("");

  const load = useCallback(() => getAdminResource<AdminUiSettings>("/admin/ui-settings", token)
    .then((loaded) => {
      setSettings(loaded);
      onSettingsChange(loaded);
    })
    .catch((error: Error) => setMessage(error.message)), [onSettingsChange, token]);

  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    setMessage("");
    try {
      const saved = await updateAdminResource<AdminUiSettings, AdminUiSettings>("/admin/ui-settings", token, settings);
      setSettings(saved);
      onSettingsChange(saved);
      setMessage("Settings saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Settings could not be saved");
    }
  };

  return (
    <section className="adminPanel">
      <div className="adminPanelHeading"><div><span>SETTINGS</span><h1>Workspace preferences</h1></div><p>Control the secure sign-in experience and the working density of this panel.</p></div>
      <div className="adminSettingsForm adminUiSettingsForm">
        <label>Password visibility duration
          <div className="adminRangeSetting"><input max="10" min="1" onChange={(event) => setSettings({ ...settings, password_reveal_seconds: Number(event.target.value) })} type="range" value={settings.password_reveal_seconds} /><strong>{settings.password_reveal_seconds} sec</strong></div>
          <small>Visible passwords automatically hide after this duration.</small>
        </label>
        <label>Workspace density<select onChange={(event) => setSettings({ ...settings, density: event.target.value as AdminUiSettings["density"] })} value={settings.density}><option value="compact">Compact</option><option value="comfortable">Comfortable</option></select></label>
        <label className="adminToggle"><input checked={settings.notifications_enabled} onChange={(event) => setSettings({ ...settings, notifications_enabled: event.target.checked })} type="checkbox" />Show work notifications in the top bar</label>
        <button onClick={() => void save()} type="button">Save Settings</button>
        {message ? <small className="adminNotice">{message}</small> : null}
      </div>
    </section>
  );
};
