"use client";

import { useEffect, useState } from "react";
import type { PublicLegalPage } from "../types/managedContent";
import { apiRoot } from "../config/api";
import { managedRichHtml } from "../data/richText";
import { CallToActionSection } from "./CallToActionSection";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

type LegalPageProps = {
  slug: string;
};

const legalFallbacks: Record<string, PublicLegalPage> = {
  privacy: {
    slug: "privacy",
    title: "Privacy Policy",
    content: "<p>GNSRL collects only the information needed to respond to enquiries, review applications and operate research participation services.</p><p>Information is used for the purpose for which it was provided, kept only as long as reasonably necessary and shared only when required for service delivery, safety or law. Contact GNSRL to request access, correction or deletion of personal information, subject to applicable obligations.</p>",
    is_visible: true,
  },
  terms: {
    slug: "terms",
    title: "Terms of Use",
    content: "<p>This website provides general information about GNSRL research, programs, publications and participation opportunities.</p><p>Content is provided for education and information and is not medical, legal or professional advice. Users should respect intellectual property, cite published work appropriately and avoid misuse of website services or materials.</p>",
    is_visible: true,
  },
  accessibility: {
    slug: "accessibility",
    title: "Accessibility",
    content: "<p>GNSRL aims to make its digital information understandable, navigable and usable across devices and assistive technologies.</p><p>We continue to improve semantic structure, keyboard access, contrast, text alternatives and motion preferences. Please contact GNSRL if you encounter an access barrier.</p>",
    is_visible: true,
  },
};

export const LegalPage = ({ slug }: LegalPageProps) => {
  const fallbackPage = legalFallbacks[slug] ?? null;
  const [page, setPage] = useState<PublicLegalPage | null>(fallbackPage);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    fetch(`${apiRoot}/public/legal/${slug}`)
      .then((response) => {
        if (!response.ok) throw new Error("Legal page unavailable");
        return response.json();
      })
      .then(setPage)
      .catch(() => setHasFailed(true));
  }, [slug]);

  const title = page?.title ?? (hasFailed ? "Page unavailable" : "Loading…");
  const content = page?.content ?? (hasFailed
    ? "This legal page is currently hidden or has not been published."
    : undefined);

  return (
    <>
      <section className="managedDetailHero">
        <SiteHeader />
        <div className="shell managedDetailHeading"><div className="eyebrow">LEGAL</div><h1>{title}</h1></div>
      </section>
      <main className="publicPage contentSection shell managedDetailBody">
        {content ? <div className="managedLongText managedRichText" dangerouslySetInnerHTML={{ __html: managedRichHtml(content) }} /> : null}
      </main>
      <CallToActionSection />
      <SiteFooter />
    </>
  );
};
