"use client";

import { useEffect, useState } from "react";
import { apiRoot } from "../config/api";
import { LoadingImage } from "./LoadingImage";

export type PublicPartner = {
  id: string;
  name: string;
  logoUrl: string;
  websiteUrl: string;
  isVisible: boolean;
};

type PartnerSettings = {
  isVisible: boolean;
  partners: PublicPartner[];
};

export const PartnerDirectory = () => {
  const [settings, setSettings] = useState<PartnerSettings | null>(null);

  useEffect(() => {
    let isActive = true;
    fetch(`${apiRoot}/public/partnerships`)
      .then((response) => response.ok ? response.json() : null)
      .then((data) => { if (isActive && data) setSettings(data); })
      .catch(() => undefined);
    return () => { isActive = false; };
  }, []);

  if (!settings?.isVisible || !settings.partners.length) return null;

  return (
    <div className="partnerDirectory">
      <div className="partnerDirectoryHeading"><div className="eyebrow">OUR PARTNERS</div><h3>Organizations working with GNSRL.</h3></div>
      <div className="partnerLogoGrid">
        {settings.partners.map((partner) => {
          const content = <><LoadingImage src={partner.logoUrl} alt={`${partner.name} logo`} /><span>{partner.name}</span></>;
          return partner.websiteUrl
            ? <a href={partner.websiteUrl} key={partner.id} rel="noreferrer" target="_blank">{content}</a>
            : <div key={partner.id}>{content}</div>;
        })}
      </div>
    </div>
  );
};
