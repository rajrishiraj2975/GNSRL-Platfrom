"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { apiRoot } from "../config/api";
import { defaultPublications, type PublicationEntry } from "../data/publicationContent";
import { managedRichHtml } from "../data/richText";
import type { PublicContentEntry } from "../types/managedContent";
import { CallToActionSection } from "./CallToActionSection";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

const fallbackSections = [
  ["Introduction", "Emerging intelligent systems increasingly shape how people understand information, make decisions and participate in society. This work examines those changes through a human centred and interdisciplinary research lens."],
  ["Methods", "The study connects evidence from neuroscience, technology, psychology, law and ethics. It considers not only what a system can do, but how its use affects autonomy, wellbeing, trust and accountable decision making."],
  ["Results", "Responsible innovation requires clear purpose, proportionate data use, meaningful consent and governance that remains visible throughout the research lifecycle."],
  ["Discussion", "The findings support systems designed around human agency, scientific integrity and public value."],
];

const isPublicationEntry = (entry: PublicContentEntry): entry is PublicationEntry => "publicationType" in entry;
const formatDate = (value?: string) => value ? new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value)) : "Publication record";

export const PublicationDetailPage = ({ slug }: { slug: string }) => {
  const fallback = defaultPublications.find((item) => item.slug === slug) ?? null;
  const [entry, setEntry] = useState<PublicContentEntry | PublicationEntry | null>(fallback);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch(`${apiRoot}/public/content/${slug}`)
      .then((response) => {
        if (!response.ok) throw new Error("Publication not found");
        return response.json();
      })
      .then(setEntry)
      .catch(() => setFailed(!fallback));
  }, [fallback, slug]);

  const record = entry && !isPublicationEntry(entry) ? entry : null;
  const type = entry && isPublicationEntry(entry) ? entry.publicationType : record?.category_name || "Research Paper";
  const authors = entry && isPublicationEntry(entry) ? entry.authors : record?.author_name || "GNSRL Research Community";
  const domain = entry && isPublicationEntry(entry) ? entry.domain : "Interdisciplinary Research";
  const published = entry && isPublicationEntry(entry) ? entry.publishedLabel : formatDate(record?.published_at);
  const keywords = useMemo(() => entry && isPublicationEntry(entry)
    ? entry.keywords
    : record?.keywords?.length ? record.keywords : [record?.category_name || "GNSRL Research", domain], [domain, entry, record]);

  if (failed) {
    return <><section className="scholarlyDetailHero"><SiteHeader /><div className="shell scholarlyDetailHeading"><div className="eyebrow">RESEARCH LIBRARY</div><h1>Research record not found.</h1></div></section><main className="shell scholarlyReadingShell"><p>This scholarly record is unavailable or has not been published.</p></main><CallToActionSection /><SiteFooter /></>;
  }

  return (
    <div className="scholarlyDetailPage">
      <section className="scholarlyDetailHero">
        <SiteHeader />
        <div className="shell scholarlyDetailHeading">
          <div className="eyebrow">{type}</div>
          <h1>{entry?.header ?? "Loading research record…"}</h1>
          <p className="scholarlyAuthors">{authors}</p>
          <div className="scholarlyHeroMeta">
            <span>{published}</span><span>{record?.journal_title || domain}</span>
            {record?.doi ? <span>DOI {record.doi}</span> : null}
            <span>{record?.peer_review_status || "Scholarly record"}</span>
          </div>
        </div>
      </section>

      <nav className="scholarlyArticleNav" aria-label="Article sections">
        <div className="shell"><a href="#abstract">Abstract</a><a href="#article">Article</a><a href="#declarations">Declarations</a><a href="#references">References</a><a href="#record">Record</a></div>
      </nav>

      <main className="shell scholarlyReadingShell">
        <article className="scholarlyArticleBody">
          <section className="scholarlyAbstract" id="abstract">
            <div className="eyebrow">ABSTRACT</div>
            <div className="scholarlyAbstractText" dangerouslySetInnerHTML={{ __html: managedRichHtml(entry?.description || "This scholarly record is being prepared for publication.") }} />
          </section>

          <section className="scholarlyKeywordSection" aria-label="Keywords">
            <h2>Keywords</h2><div className="scholarlyKeywords">{keywords.filter(Boolean).map((keyword) => <span key={keyword}>{keyword}</span>)}</div>
          </section>

          <section className="scholarlyMainArticle" id="article">
            {entry?.content ? <div className="scholarlyManagedContent managedRichText" dangerouslySetInnerHTML={{ __html: managedRichHtml(entry.content) }} /> : fallbackSections.map(([heading, body]) => <section key={heading}><h2>{heading}</h2><p>{body}</p></section>)}
          </section>

          <section className="scholarlyDeclarations" id="declarations">
            <div className="eyebrow">DECLARATIONS</div>
            <h2>Research integrity and disclosures</h2>
            <dl>
              <div><dt>Data availability</dt><dd>{record?.data_availability || "Data availability is documented with the permanent publication record."}</dd></div>
              <div><dt>Ethics statement</dt><dd>{record?.ethics_statement || "Applicable ethical review and participant protections are reported in the manuscript."}</dd></div>
              <div><dt>Author contributions</dt><dd>{record?.author_contributions || "Contributor roles and authorship are retained with the approved record."}</dd></div>
              <div><dt>Funding</dt><dd>{record?.funding_statement || "Funding information is reported by the authors."}</dd></div>
              <div><dt>Competing interests</dt><dd>{record?.conflict_statement || "Any competing interests are declared by the authors."}</dd></div>
            </dl>
          </section>

          <section id="references">
            <div className="eyebrow">REFERENCES</div>
            <h2>Sources cited in this work</h2>
            {record?.references_html ? <div className="scholarlyReferences managedRichText" dangerouslySetInnerHTML={{ __html: managedRichHtml(record.references_html) }} /> : <ol className="scholarlyReferences"><li>GNSRL research and governance framework. GenNeuroSociety Research Lab.</li><li>Supporting interdisciplinary evidence and sources are retained with the permanent scholarly record.</li></ol>}
          </section>

          <section className="scholarlyRecordPanel" id="record">
            <div><div className="eyebrow">PUBLICATION RECORD</div><h2>Read, cite or download this publication.</h2><p>{record?.citation_text || `${authors}. ${entry?.header || "GNSRL scholarly record"}. ${record?.journal_title || "GenNeuroSociety Research Lab"}.`}</p></div>
            <div className="scholarlyActions"><Link className="button secondaryButton" href="/publications">Back to Library</Link>{record?.document_url ? <a className="button secondaryButton" href={record.document_url} rel="noreferrer" target="_blank">Download DOCX</a> : null}{entry?.external_url ? <a className="button primaryButton" href={entry.external_url} target="_blank" rel="noreferrer">Open trusted source</a> : null}</div>
          </section>
        </article>
      </main>
      <CallToActionSection /><SiteFooter />
    </div>
  );
};
