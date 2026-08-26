"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { apiRoot } from "../config/api";
import { defaultInsights, insightTypeLabel, interviewFormatLabel, type InsightContentType, type InsightEntry } from "../data/insightContent";
import { managedPlainText } from "../data/richText";
import { LoadingImage } from "./LoadingImage";

type ShowcaseResponse = {
  featured: { items: InsightEntry[] };
  gnsrl_news: { items: InsightEntry[] };
  market_news: { items: InsightEntry[] };
};

const contentTabs: Array<{ label: string; value: "all" | InsightContentType }> = [
  { label: "All", value: "all" }, { label: "Interviews", value: "interview" },
  { label: "Perspectives", value: "perspective" }, { label: "News", value: "news" },
  { label: "Updates", value: "update" },
];
const dateLabel = (value: string) => value ? new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${value}T00:00:00`)) : "Date to be announced";
const entryHref = (entry: InsightEntry) => entry.news_origin === "market" && entry.external_url ? entry.external_url : `/insights/${entry.slug}`;
const entryAction = (entry: InsightEntry) => entry.news_origin === "market" ? "Read at source" : entry.interview_format === "video" ? "Watch interview" : entry.interview_format === "q-and-a" ? "Read interview" : ["news", "update"].includes(entry.content_type) ? "Read update" : "Read insight";

const InsightBadge = ({ entry }: { entry: InsightEntry }) => <div className="insightBadges"><span>{entry.interview_format ? interviewFormatLabel(entry.interview_format) : insightTypeLabel(entry.content_type)}</span>{entry.topic ? <span>{entry.topic}</span> : null}</div>;

const InsightCard = ({ entry }: { entry: InsightEntry }) => {
  return <article className="insightCard plaCard plaHoverStandard"><div className="insightCardImage plaCardImage"><LoadingImage src={entry.image_url} alt={entry.header} />{entry.interview_format === "video" ? <span className="insightPlayMark" aria-hidden="true">▶</span> : null}</div><div className="insightCardBody plaCardBody"><InsightBadge entry={entry} /><h3 className="plaCardTitle">{entry.header}</h3><p className="plaCardDescription">{managedPlainText(entry.description)}</p><div className="insightCardMeta"><span>{dateLabel(entry.published_at)}</span><span>{entry.duration_label}</span></div><a className="plaCardAction" href={entryHref(entry)} rel="noopener noreferrer" target="_blank">{entryAction(entry)}</a></div></article>;
};

const SectionIntro = ({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) => <div className="insightSectionIntro"><div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2></div><p>{description}</p></div>;

const NewsColumn = ({ eyebrow, title, items, market = false }: { eyebrow: string; title: string; items: InsightEntry[]; market?: boolean }) => <div className="insightNewsColumn"><div className="eyebrow">{eyebrow}</div><h3>{title}</h3><div className="insightNewsList">{items.map((entry) => <article key={entry.id}><div><span>{entry.source_name || (market ? "External source" : "GNSRL")} · {dateLabel(entry.published_at)}</span><h4>{entry.header}</h4></div><a href={entryHref(entry)} rel="noopener noreferrer" target="_blank">{market ? "Visit source" : "Read update"} <span aria-hidden="true">→</span></a></article>)}</div></div>;

export const InsightsDirectory = () => {
  const [entries, setEntries] = useState<InsightEntry[]>(defaultInsights);
  const [showcases, setShowcases] = useState<ShowcaseResponse | null>(null);
  const [query, setQuery] = useState("");
  const [contentType, setContentType] = useState<"all" | InsightContentType>("all");
  const [topic, setTopic] = useState("all");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch(`${apiRoot}/public/content?kind=insight&limit=100&all=true`).then((response) => response.ok ? response.json() : Promise.reject()),
      fetch(`${apiRoot}/public/content-showcase?kind=insight`).then((response) => response.ok ? response.json() : Promise.reject()),
    ]).then(([items, managedShowcases]: [InsightEntry[], ShowcaseResponse]) => { setEntries(items); setShowcases(managedShowcases); })
      .catch(() => setEntries(defaultInsights.filter((entry) => entry.interview_format !== "video" || Boolean(entry.external_url))));
  }, []);

  const ordered = useMemo(() => [...entries].sort((left, right) => right.published_at.localeCompare(left.published_at) || left.display_order - right.display_order), [entries]);
  const featuredItems = (showcases?.featured.items.length ? showcases.featured.items : ordered.filter((entry) => entry.is_featured)).slice(0, 2);
  const topics = useMemo(() => [...new Set(entries.map((entry) => entry.topic).filter(Boolean))].sort().slice(0, 6), [entries]);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return ordered.filter((entry) => {
      const matchesQuery = !normalized || [entry.header, entry.description, entry.author_name, entry.topic, entry.source_name || ""].some((value) => value.toLowerCase().includes(normalized));
      return matchesQuery && (contentType === "all" || entry.content_type === contentType) && (topic === "all" || entry.topic === topic);
    });
  }, [contentType, ordered, query, topic]);
  const visibleExplore = showAll ? filtered : filtered.slice(0, 4);
  const fallbackNews = ordered.filter((entry) => ["news", "update"].includes(entry.content_type));
  const gnsrlNews = (showcases?.gnsrl_news.items.length ? showcases.gnsrl_news.items : fallbackNews.filter((entry) => entry.news_origin !== "market")).slice(0, 4);
  const marketNews = (showcases?.market_news.items.length ? showcases.market_news.items : fallbackNews.filter((entry) => entry.news_origin === "market")).slice(0, 4);

  if (!featuredItems.length) return <section className="insightEmptySection"><div className="shell"><h2>Insights are being prepared.</h2><p>Please return soon for conversations and updates from GNSRL.</p></div></section>;

  return <>
    <section className="insightFeaturedSection"><div className="shell insightSectionContent"><SectionIntro eyebrow="FEATURED INSIGHTS" title="Start with the ideas shaping the conversation." description="Two timely conversations, perspectives or updates selected by the GNSRL editorial team." /><div className="insightGrid insightFeaturedGrid">{featuredItems.map((entry) => <InsightCard entry={entry} key={entry.id} />)}</div></div></section>
    <section className="insightExploreSection" id="all-insights"><div className="shell insightSectionContent"><SectionIntro eyebrow="EXPLORE INSIGHTS" title="Find the conversation relevant to your question." description="Browse every approved interview, perspective, news item and research update." /><div className="insightTopicPills" aria-label="Browse by topic"><button className={topic === "all" ? "active" : ""} onClick={() => setTopic("all")} type="button">All topics</button>{topics.map((item) => <button className={topic === item ? "active" : ""} key={item} onClick={() => setTopic(item)} type="button">{item}</button>)}</div><div className="insightExploreControls"><label className="insightSearch"><span>Search insights</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title, guest, source, topic or keyword" /></label><div className="insightTypeTabs" aria-label="Content type">{contentTabs.map((item) => <button className={contentType === item.value ? "active" : ""} key={item.value} onClick={() => setContentType(item.value)} type="button">{item.label}</button>)}</div></div><div className="insightResultCount" aria-live="polite">{filtered.length} {filtered.length === 1 ? "insight" : "insights"}</div>{visibleExplore.length ? <div className="insightGrid insightArchiveGrid plaGrid plaGridFour">{visibleExplore.map((entry) => <InsightCard entry={entry} key={entry.id} />)}</div> : <div className="insightArchiveEmpty"><h3>No matching insights found.</h3><p>Try a broader keyword, topic or content type.</p></div>}{filtered.length > 4 ? <button className="insightShowAll" onClick={() => setShowAll((current) => !current)} type="button">{showAll ? "Show latest four" : `Explore all ${filtered.length} insights`}</button> : null}</div></section>
    <section className="insightNewsDeskSection" id="news-desk"><div className="shell insightSectionContent"><SectionIntro eyebrow="NEWS DESK" title="Research news, without another wall of cards." description="GNSRL announcements sit beside selected market developments. External items always identify their source and open the original publisher." /><div className="insightNewsColumns"><NewsColumn eyebrow="FROM GNSRL" title="GNSRL Newsroom" items={gnsrlNews} /><NewsColumn eyebrow="FROM THE FIELD" title="Research & Market Watch" items={marketNews} market /></div><Link className="insightSectionLink" href="#all-insights">Search all news and insights</Link></div></section>
  </>;
};
