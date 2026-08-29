"use client";

import { useEffect, useState } from "react";
import type { PublicContentEntry } from "../types/managedContent";
import { apiRoot } from "../config/api";
import { CallToActionSection } from "./CallToActionSection";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";
import { LoadingImage } from "./LoadingImage";
import { managedRichHtml } from "../data/richText";
import { defaultPrograms } from "../data/programContent";

type ManagedContentDetailPageProps = {
  kind: "program" | "publication";
  slug: string;
};

export const ManagedContentDetailPage = ({ kind, slug }: ManagedContentDetailPageProps) => {
  const fallbackEntry = kind === "program" ? defaultPrograms.find((item) => item.slug === slug) ?? null : null;
  const [entry, setEntry] = useState<PublicContentEntry | null>(fallbackEntry);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    fetch(`${apiRoot}/public/content/${slug}`)
      .then((response) => {
        if (!response.ok) throw new Error("Content not found");
        return response.json();
      })
      .then(setEntry)
      .catch(() => setHasFailed(!fallbackEntry));
  }, [fallbackEntry, slug]);

  if (hasFailed) {
    return (
      <>
        <section className="managedDetailHero"><SiteHeader /><div className="shell managedDetailHeading"><h1>Content not found</h1></div></section>
        <main className="publicPage contentSection shell managedDetailBody"><p>This page is unavailable or has not been published.</p></main>
        <CallToActionSection />
        <SiteFooter />
      </>
    );
  }

  return (
    <>
      <section className="managedDetailHero">
        <SiteHeader />
        <div className="shell managedDetailHeading">
          <div className="eyebrow">{kind.toUpperCase()}</div>
          <h1>{entry?.header ?? "Loading…"}</h1>
          {entry?.description && <div className="managedRichText" dangerouslySetInnerHTML={{ __html: managedRichHtml(entry.description) }} />}
        </div>
      </section>
      <main className="publicPage contentSection shell managedDetailBody">
        {entry?.image_url && <LoadingImage src={entry.image_url} alt={entry.header} />}
        {entry?.content && <div className="managedLongText managedRichText" dangerouslySetInnerHTML={{ __html: managedRichHtml(entry.content) }} />}
        {entry?.download_url && <a className="button secondaryButton" download href={entry.download_url}>Download PDF</a>}
        {entry?.external_url && <a className="button primaryButton" href={entry.external_url} target="_blank" rel="noreferrer">Open original content</a>}
      </main>
      <CallToActionSection />
      <SiteFooter />
    </>
  );
};
