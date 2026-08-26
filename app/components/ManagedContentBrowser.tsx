"use client";

import { useEffect, useState } from "react";
import type { PublicContentEntry } from "../types/managedContent";
import { apiRoot } from "../config/api";
import { LoadingImage } from "./LoadingImage";
import { managedPlainText } from "../data/richText";
import { programDomainOptions } from "../data/contentTaxonomy";

type ManagedContentBrowserProps = {
  kind: "program" | "publication";
};

export const ManagedContentBrowser = ({ kind }: ManagedContentBrowserProps) => {
  const [entries, setEntries] = useState<PublicContentEntry[]>([]);
  const [search, setSearch] = useState("");
  const [domain, setDomain] = useState("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const normalized = search.trim();
    const hasCriteria = Boolean(normalized || domain !== "all");
    if (!hasCriteria) return;
    const controller = new AbortController();
    let active = true;
    const timer = window.setTimeout(() => {
      const query = new URLSearchParams({ kind, limit: "100", sort: sortOrder });
      if (normalized) query.set("search", normalized);
      if (domain !== "all") query.set("domain", domain);
      setIsLoading(true);
      fetch(`${apiRoot}/public/content?${query}`, { signal: controller.signal })
        .then((response) => {
          if (!response.ok) throw new Error("Program search unavailable");
          return response.json();
        })
        .then((content: PublicContentEntry[]) => {
          if (active) setEntries(content);
        })
        .catch((reason: Error) => {
          if (active && reason.name !== "AbortError") setEntries([]);
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [domain, kind, search, sortOrder]);

  const hasCriteria = Boolean(search.trim() || domain !== "all");

  return (
    <div className="managedContent">
      <div className="contentArchiveControls contentArchiveControlsThree">
        <label className="contentArchiveSearch"><span>Search programs</span><input aria-label="Search programs" placeholder="Search by program title or keyword" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label><span>Program domain</span><select value={domain} onChange={(event) => setDomain(event.target.value)}><option value="all">All domains</option>{programDomainOptions.map((option) => <option value={option} key={option}>{option}</option>)}</select></label>
        <label><span>Sort</span><select value={sortOrder} onChange={(event) => setSortOrder(event.target.value as "newest" | "oldest")}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label>
      </div>
      {hasCriteria ? <div className="contentResultCount" aria-live="polite">{isLoading ? "Searching programs…" : `${entries.length} ${entries.length === 1 ? "program" : "programs"}`}</div> : null}
      <div className="managedContentGrid">
        {(hasCriteria ? entries : []).map((entry) => (
          <article key={entry.id}>
            {entry.image_url ? <LoadingImage src={entry.image_url} alt="" /> : <div className="managedImagePlaceholder" />}
            <small>{entry.domains?.join(" · ") || kind.toUpperCase()}</small>
            <h3>{entry.header}</h3>
            <p>{managedPlainText(entry.description)}</p>
            <a href={`/${kind}s/${entry.slug}`} target="_blank" rel="noopener noreferrer">Open {kind}</a>
          </article>
        ))}
      </div>
      {!hasCriteria ? <p className="managedEmpty">Enter a program title or choose a domain to search the complete program list.</p> : !isLoading && !entries.length ? <p className="managedEmpty">No matching programs were found.</p> : null}
    </div>
  );
};
