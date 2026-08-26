import { platformHeroes } from "../data/platformPages";
import { CallToActionSection } from "./CallToActionSection";
import { InnerPageHero } from "./InnerPageHero";
import { PublicationArchiveSearch } from "./PublicationArchiveSearch";
import { SiteFooter } from "./SiteFooter";
import { LibraryShowcases } from "./LibraryShowcases";

const pathway = [
  ["Submission", "Structured manuscript"],
  ["Review", "Editorial decisions"],
  ["Copyediting", "Language and references"],
  ["Production", "Figures, tables and PDF"],
  ["Publication", "DOI and citation"],
  ["Preservation", "Versions and archive"],
];

const SectionIntro = ({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) => (
  <div className="librarySectionIntro">
    <div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2></div>
    <p>{description}</p>
  </div>
);

export const PublicationsPage = () => {
  const hero = platformHeroes.publications;
  return (
    <div className="publicationsPage researchLibraryPage">
      <InnerPageHero eyebrow={hero.eyebrow} title={hero.title} headline={hero.headline} description={hero.description} image={hero.image} imageAlt={hero.imageAlt ?? "GNSRL research library"} variant={hero.variant} primaryLabel="Explore latest research" primaryHref="#current-research" secondaryLabel="Search the library" secondaryHref="#library-search" />
      <main className="publicPage researchLibraryContent">
        <LibraryShowcases />
        <section className="libraryBrowseSection"><div className="shell librarySectionContent">
          <SectionIntro eyebrow="JOURNALS AND ISSUES" title="Browse the scholarly record in context." description="Use research papers for individual records. Use journals, volumes and issues to explore connected bodies of work with shared editorial context." />
          <div className="libraryBrowseGrid">
            <a className="libraryBrowseCard plaHoverStandard" href="#library-search"><span>RP</span><div><h3 className="plaCardTitle">Research Papers and Articles</h3><p>Browse every paper by title, author, keyword, DOI, research domain and publication date.</p><strong className="plaCardAction">Explore all papers →</strong></div></a>
            <a className="libraryBrowseCard plaHoverStandard" href="#library-search"><span>JI</span><div><h3 className="plaCardTitle">Journals, Volumes and Issues</h3><p>Move from a journal to a volume, an issue and every article published within that scholarly record.</p><strong className="plaCardAction">Browse journals and issues →</strong></div></a>
          </div>
        </div></section>
        <section className="libraryPathwaySection"><div className="shell librarySectionContent">
          <SectionIntro eyebrow="PUBLICATION PATHWAY" title="From manuscript to scholarly record." description="Every published record moves through a controlled workflow that preserves authorship, review history, figures, tables, references and final files." />
          <ol className="libraryPathway">{pathway.map(([name, detail], index) => <li key={name}><span>{String(index + 1).padStart(2, "0")}</span><strong>{name}</strong><small>{detail}</small></li>)}</ol>
        </div></section>
        <section className="librarySearchSection" id="library-search"><div className="shell librarySectionContent">
          <SectionIntro eyebrow="SEARCH THE COMPLETE LIBRARY" title="Find research by record, subject or date." description="OnScreen papers appear above. Every searchable scholarly record remains available here without requiring an image card." />
          <PublicationArchiveSearch />
        </div></section>
      </main>
      <CallToActionSection /><SiteFooter />
    </div>
  );
};
