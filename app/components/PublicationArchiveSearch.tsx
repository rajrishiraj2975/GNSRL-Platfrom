"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { apiRoot } from "../config/api";
import { defaultPublications } from "../data/publicationContent";
import type { PublicContentEntry } from "../types/managedContent";

type Category = { id: number; name: string };
type SortOrder = "newest" | "oldest";

export const PublicationArchiveSearch = () => {
  const [query, setQuery] = useState("");
  const [entries, setEntries] = useState<PublicContentEntry[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState("all");
  const [domain, setDomain] = useState("all");
  const [published, setPublished] = useState("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [showcase, setShowcase] = useState(() => typeof window === "undefined" ? "all" : new URLSearchParams(window.location.search).get("showcase") || "all");
  const deferredQuery = useDeferredValue(query.trim());

  useEffect(() => {
    fetch(`${apiRoot}/public/publication-categories`)
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const hasCriteria = Boolean(deferredQuery || category !== "all" || domain !== "all" || published !== "all" || showcase !== "all");
    const parameters = new URLSearchParams({
      kind: "publication",
      limit: hasCriteria ? "100" : "8",
      sort: sortOrder,
    });
    if (deferredQuery) parameters.set("search", deferredQuery);
    if (category !== "all") parameters.set("category", category);
    if (showcase !== "all") parameters.set("showcase", showcase);
    if (!hasCriteria) parameters.set("search_list", "true");
    if (domain !== "all" || published !== "all") parameters.set("all", "true");
    fetch(`${apiRoot}/public/content?${parameters}`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Search unavailable")))
      .then(setEntries)
      .catch((reason: Error) => { if (reason.name !== "AbortError") setEntries(null); });
    return () => controller.abort();
  }, [category, deferredQuery, showcase, sortOrder]);

  const records = useMemo(() => {
    const source = entries === null
      ? defaultPublications.map((entry) => ({ entry, fallback: entry }))
      : entries.map((entry, index) => ({ entry, fallback: defaultPublications[index % defaultPublications.length] }));
    const filtered = source.filter(({ entry, fallback }) => {
      const entryDomain = entry.domains?.[0] || fallback.domain;
      const year = entry.published_at?.slice(0, 4) || fallback.year;
      return (domain === "all" || entryDomain === domain) && (published === "all" || year === published);
    });
    const hasSearchCriteria = Boolean(deferredQuery || category !== "all" || domain !== "all" || published !== "all" || showcase !== "all");
    return hasSearchCriteria ? filtered : filtered.slice(0, 8);
  }, [category, deferredQuery, domain, entries, published, showcase]);

  return <div className="librarySearchTool">
    <div className="librarySearchControls">
      <label className="librarySearchInput"><span>Search research</span><input aria-label="Search research by title, author, keyword or DOI" onChange={(event) => setQuery(event.target.value)} placeholder="Title, author, keyword or DOI" type="search" value={query} /></label>
      <label><span>Publication type</span><select value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">All types</option>{categories.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}</select></label>
      <label><span>Research domain</span><select value={domain} onChange={(event) => setDomain(event.target.value)}><option value="all">All domains</option>{[...new Set(defaultPublications.map((item) => item.domain))].map((item) => <option key={item}>{item}</option>)}</select></label>
      <label><span>Published</span><select value={published} onChange={(event) => setPublished(event.target.value)}><option value="all">Month · Year</option><option value="2026">2026</option><option value="2025">2025</option></select></label>
      <label><span>Sort</span><select value={sortOrder} onChange={(event) => setSortOrder(event.target.value as SortOrder)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label>
      <label><span>Showcase</span><select value={showcase} onChange={(event) => setShowcase(event.target.value)}><option value="all">Complete Library</option><option value="current_research">Current Research</option><option value="latest_research">Latest Research</option></select></label>
    </div>
    <div className="librarySearchResults" aria-live="polite">
      {records.map(({ entry, fallback }) => <article key={entry.id}><small>{entry.category_name || fallback.publicationType}</small><div><h3>{entry.header}</h3><p>{fallback.authors} · {entry.domains?.[0] || fallback.domain}</p></div><span>{fallback.publishedLabel}</span><a href={`/publications/${entry.slug}`} target="_blank" rel="noopener noreferrer">View →</a></article>)}
      {!records.length ? <div className="libraryEmptyResult"><strong>No matching records found.</strong><span>Try a broader title, keyword, domain or publication date.</span></div> : null}
    </div>
  </div>;
};
