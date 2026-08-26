"use client";

import { useEffect, useState } from "react";
import { getAdminResource, updateAdminResource } from "../api";
import type { SocialLinkSetting } from "../types";

type SocialSettingsPanelProps = {
  token: string;
};

export const SocialSettingsPanel = ({ token }: SocialSettingsPanelProps) => {
  const [links, setLinks] = useState<SocialLinkSetting[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    getAdminResource<SocialLinkSetting[]>("/admin/social", token).then(setLinks);
  }, [token]);

  const updateLink = (platform: string, changes: Partial<SocialLinkSetting>) => {
    setLinks((currentLinks) => currentLinks.map((link) => (
      link.platform === platform ? { ...link, ...changes } : link
    )));
  };

  const saveLink = async (link: SocialLinkSetting) => {
    const savedLink = await updateAdminResource<SocialLinkSetting, SocialLinkSetting>(
      `/admin/social/${link.platform}`,
      token,
      link,
    );
    updateLink(link.platform, savedLink);
    setMessage(`${link.platform} settings saved.`);
  };

  return (
    <section className="adminPanel">
      <div className="adminPanelHeading"><div><span>ICONS</span><h1>Social icons and links</h1></div><p>Hide, show and update all four social destinations.</p></div>
      <div className="socialEditorGrid">
        {links.map((link) => (
          <article key={link.platform}>
            <div className="socialPlatform">{link.platform}</div>
            <label>Destination URL<input placeholder="https://" value={link.url} onChange={(event) => updateLink(link.platform, { url: event.target.value })} /></label>
            <label className="adminToggle"><input checked={link.is_visible} type="checkbox" onChange={(event) => updateLink(link.platform, { is_visible: event.target.checked })} />Visible on website</label>
            <button onClick={() => saveLink(link)} type="button">Save</button>
          </article>
        ))}
      </div>
      {message && <div className="adminSuccess">{message}</div>}
    </section>
  );
};
