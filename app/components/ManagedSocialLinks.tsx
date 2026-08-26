"use client";

import { useEffect, useState } from "react";
import { socialLinks as fallbackLinks } from "../data/homeContent";
import { getPublicSettings } from "../lib/publicSettings";
import { SocialIconButton } from "./SocialIconButton";

export const ManagedSocialLinks = () => {
  const [links, setLinks] = useState(fallbackLinks);

  useEffect(() => {
    getPublicSettings()
      .then((settings) => setLinks(settings.social.map((link) => ({
        platform: link.platform,
        label: link.platform,
        href: link.url || "#",
        isVisible: link.is_visible,
      }))))
      .catch(() => undefined);
  }, []);

  return (
    <div className="socialLinks">
      {links.filter(({ isVisible }) => isVisible).map((link) => (
        <SocialIconButton key={link.platform} socialLink={link} />
      ))}
    </div>
  );
};
