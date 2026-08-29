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
const formatDate = (value?: string) => value ? new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value)) : "";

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
  const publicationAuthors = record?.publication_authors?.length
    ? record.publication_authors
    : entry && isPublicationEntry(entry) ? [{ id: "legacy", name: entry.authors, affiliation: "" }] : [];
  const authorText = publicationAuthors.map((author) => author.name).join("; ");
  const domain = entry && isPublicationEntry(entry) ? entry.domain : "Interdisciplinary Research";
  const published = entry && isPublicationEntry(entry) ? entry.publishedLabel : formatDate(record?.published_at);
  const keywords = useMemo(() => entry && isPublicationEntry(entry)
    ? entry.keywords
    : record?.keywords || [], [entry, record]);
  const declarations = record ? [
    ["Data availability", record.data_availability],
    ["Ethics statement", record.ethics_statement],
    ["Author contributions", record.author_contributions],
    ["Funding", record.funding_statement],
    ["Competing interests", record.conflict_statement],
    ["Acknowledgements", record.acknowledgements],
  ].filter((item): item is [string, string] => Boolean(item[1])) : [];
  const hasAbstract = Boolean(entry?.description);
  const hasArticle = Boolean(entry?.content) || Boolean(entry && isPublicationEntry(entry));
  const hasReferences = Boolean(record?.references_html);
  const citation = record?.citation_text || (entry && isPublicationEntry(entry)
    ? `${authorText}. ${entry.header}. GenNeuroSociety Research Lab.`
    : "");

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
          {publicationAuthors.length ? <div className="scholarlyAuthors">{publicationAuthors.map((author) => <div key={author.id}><strong>{author.name}</strong>{author.affiliation ? <span>{author.affiliation}</span> : null}</div>)}</div> : null}
          <div className="scholarlyHeroMeta">
            {published ? <span>{published}</span> : null}
            {(record?.journal_title || (entry && isPublicationEntry(entry) ? domain : "")) ? <span>{record?.journal_title || domain}</span> : null}
            {record?.volume ? <span>Volume {record.volume}</span> : null}
            {record?.issue ? <span>Issue {record.issue}</span> : null}
            {record?.page_range ? <span>Pages {record.page_range}</span> : null}
            {record?.doi ? <span>DOI {record.doi}</span> : null}
            {record?.license_label ? <span>{record.license_label}</span> : null}
            {record?.peer_review_status ? <span>{record.peer_review_status}</span> : null}
          </div>
        </div>
      </section>

      <nav className="scholarlyArticleNav" aria-label="Article sections">
        <div className="shell">{hasAbstract ? <a href="#abstract">Abstract</a> : null}{hasArticle ? <a href="#article">Article</a> : null}{declarations.length ? <a href="#declarations">Declarations</a> : null}{hasReferences ? <a href="#references">References</a> : null}<a href="#record">Record</a></div>
      </nav>

      <main className="shell scholarlyReadingShell">
        <article className="scholarlyArticleBody">
          {hasAbstract ? <section className="scholarlyAbstract" id="abstract">
            <div className="eyebrow">ABSTRACT</div>
            <div className="scholarlyAbstractText" dangerouslySetInnerHTML={{ __html: managedRichHtml(entry?.description || "") }} />
          </section> : null}

          {keywords.length ? <section className="scholarlyKeywordSection" aria-label="Keywords">
            <h2>Keywords</h2><div className="scholarlyKeywords">{keywords.filter(Boolean).map((keyword) => <span key={keyword}>{keyword}</span>)}</div>
          </section> : null}

          {hasArticle ? <section className="scholarlyMainArticle" id="article">
            {entry?.content ? <div className="scholarlyManagedContent managedRichText" dangerouslySetInnerHTML={{ __html: managedRichHtml(entry.content) }} /> : entry && isPublicationEntry(entry) ? fallbackSections.map(([heading, body]) => <section key={heading}><h2>{heading}</h2><p>{body}</p></section>) : null}
          </section> : null}

          {declarations.length ? <section className="scholarlyDeclarations" id="declarations">
            <div className="eyebrow">DECLARATIONS</div>
            <h2>Research integrity and disclosures</h2>
            <dl>{declarations.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          </section> : null}

          {hasReferences ? <section id="references">
            <div className="eyebrow">REFERENCES</div>
            <h2>Sources cited in this work</h2>
            <div className="scholarlyReferences managedRichText" dangerouslySetInnerHTML={{ __html: managedRichHtml(record?.references_html || "") }} />
          </section> : null}

          <section className="scholarlyRecordPanel" id="record">
            <div><div className="eyebrow">PUBLICATION RECORD</div><h2>Read, cite or download this publication.</h2>{citation ? <p>{citation}</p> : null}</div>
            <div className="scholarlyActions"><Link className="button secondaryButton" href="/publications">Back to Library</Link>{record?.download_url ? <a className="button secondaryButton" download href={record.download_url}>Download PDF</a> : null}{entry?.external_url ? <a className="button primaryButton" href={entry.external_url} target="_blank" rel="noreferrer">Open trusted source</a> : null}</div>
          </section>
        </article>
      </main>
      <CallToActionSection /><SiteFooter />
    </div>
  );
};
