"use client";

import { useEffect, useState } from "react";
import { apiRoot } from "../config/api";
import { defaultPublications } from "../data/publicationContent";
import type { PublicContentEntry } from "../types/managedContent";
import { managedPlainText } from "../data/richText";

type Showcase = { items: PublicContentEntry[]; total: number; has_more: boolean };
type Response = { current_research: Showcase; latest_research: Showcase };

const fallback: Response = {
  current_research: { items: defaultPublications.slice(0, 4), total: 4, has_more: false },
  latest_research: { items: defaultPublications.slice(4, 8), total: 4, has_more: false },
};

const Intro = ({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) => <div className="librarySectionIntro"><div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2></div><p>{description}</p></div>;
const href = (entry: PublicContentEntry) => entry.external_url || `/publications/${entry.slug}`;
const LibraryRecordCard = ({ entry, fallbackIndex }: { entry: PublicContentEntry; fallbackIndex: number }) => {
  const record = defaultPublications[fallbackIndex % defaultPublications.length];
  return <article className="libraryRecordCard plaHoverStandard"><small>{entry.category_name || record.publicationType}</small><h3 className="plaCardTitle">{entry.header}</h3><p className="libraryAuthors">{entry.author_name || record.authors}</p><p className="libraryAbstract">{managedPlainText(entry.description)}</p><div className="libraryTags"><span>{entry.domains?.[0] || record.domain}</span><span>{entry.keywords?.[0] || record.keywords[0]}</span></div><div className="libraryRecordMeta"><span>{entry.published_at || record.publishedLabel}</span><a href={href(entry)} target="_blank" rel="noopener noreferrer">Open record →</a></div></article>;
};

export const LibraryShowcases = () => {
  const [showcases, setShowcases] = useState(fallback);
  useEffect(() => {
    fetch(`${apiRoot}/public/content-showcase?kind=publication`)
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then(setShowcases)
      .catch(() => setShowcases(fallback));
  }, []);
  return <>
    <section className="libraryCurrentSection" id="current-research"><div className="shell librarySectionContent">
      <Intro eyebrow="CURRENT RESEARCH" title="New work from across the GNSRL community." description="Peer reviewed research, working papers and scholarly articles are presented as searchable records with stable metadata, citations and permanent access." />
      <div className="libraryRecordGrid">{showcases.current_research.items.slice(0, 4).map((entry, index) => <LibraryRecordCard entry={entry} fallbackIndex={index} key={entry.id} />)}</div>
      {showcases.current_research.has_more ? <a className="insightSectionLink" href="?showcase=current_research#library-search">Search all Current Research</a> : null}
    </div></section>
    <section className="libraryLatestSection"><div className="shell librarySectionContent">
      <Intro eyebrow="LATEST RESEARCH" title="Recently published and newly revised." description="Version history remains visible so readers can distinguish the record of publication from later corrections or updates." />
      <div className="libraryRecordGrid libraryLatestGrid">{showcases.latest_research.items.slice(0, 4).map((entry, index) => <LibraryRecordCard entry={entry} fallbackIndex={index + 4} key={entry.id} />)}</div>
      {showcases.latest_research.has_more ? <a className="insightSectionLink" href="?showcase=latest_research#library-search">Search all Latest Research</a> : null}
    </div></section>
  </>;
};
