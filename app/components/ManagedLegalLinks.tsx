"use client";

import { useEffect, useState } from "react";
import { legalLinks as fallbackLinks } from "../data/homeContent";
import { getPublicSettings } from "../lib/publicSettings";

export const ManagedLegalLinks = () => {
  const [links, setLinks] = useState(
    fallbackLinks.filter(({ isVisible }) => isVisible),
  );

  useEffect(() => {
    getPublicSettings()
      .then((settings) => setLinks(settings.legal.map((page) => ({
        title: page.title,
        href: `/legal/${page.slug}`,
        contentKey: page.slug as "accessibility" | "privacy" | "terms",
        isVisible: page.is_visible,
      }))))
      .catch(() => undefined);
  }, []);

  return <>{links.map(({ href, title }) => <a href={href} key={title}>{title}</a>)}</>;
};
