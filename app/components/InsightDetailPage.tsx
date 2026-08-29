"use client";

import { useEffect, useState } from "react";
import { apiRoot } from "../config/api";
import { defaultInsights, insightTypeLabel, interviewFormatLabel, type InsightEntry } from "../data/insightContent";
import { managedPlainText, managedQaHtml, managedRichHtml } from "../data/richText";
import { CallToActionSection } from "./CallToActionSection";
import { LoadingImage } from "./LoadingImage";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

const dateLabel = (value: string) => {
  if (!value) return "Date to be announced";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "long", year: "numeric" }).format(date);
};

const interviewContentHtml = (value: string, isWrittenQa: boolean) => {
  if (!value) return "";
  if (/<[a-z][\s\S]*>/i.test(value)) return isWrittenQa ? managedQaHtml(value) : managedRichHtml(value);

  const structured = value
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const question = block.match(/^(?:question|q)\s*:\s*([\s\S]+)/i);
      if (question) return `<h2>${question[1]}</h2>`;
      const answer = block.match(/^(?:answer|a)\s*:\s*([\s\S]+)/i);
      if (answer) return `<p>${answer[1]}</p>`;
      return `<p>${block}</p>`;
    })
    .join("");

  return isWrittenQa ? managedQaHtml(structured) : managedRichHtml(structured);
};

export const InsightDetailPage = ({ slug }: { slug: string }) => {
  const [entry, setEntry] = useState<InsightEntry | null>(() => defaultInsights.find((item) => item.slug === slug) ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch(`${apiRoot}/public/content/${slug}`)
      .then((response) => {
        if (!response.ok) throw new Error("Insight not found");
        return response.json();
      })
      .then(setEntry)
      .catch(() => setFailed(!defaultInsights.some((item) => item.slug === slug)));
  }, [slug]);

  if (failed) {
    return <><section className="insightDetailHero"><SiteHeader /><div className="shell insightDetailHeading"><div className="eyebrow">INSIGHTS</div><h1>Insight not found.</h1></div></section><main className="insightDetailBody shell"><p>This item is unavailable or has not been published.</p></main><CallToActionSection /><SiteFooter /></>;
  }

  const typeLabel = entry?.interview_format ? interviewFormatLabel(entry.interview_format) : entry ? insightTypeLabel(entry.content_type) : "Insight";
  const isInterview = entry?.content_type === "interview";

  if (isInterview && entry) {
    const formatLabel = entry.interview_format === "video" ? "VIDEO INTERVIEW" : "WRITTEN Q&A";
    const descriptionIsBiography = /^about\s+(?:the\s+)?(?:author|guest)\b/i.test(managedPlainText(entry.description || ""));
    return (
      <div className="insightDetailPage insightInterviewPage">
        <section className="insightDetailHero insightInterviewHero">
          <SiteHeader />
          <div className="shell insightInterviewHeroGrid">
            <div className="insightInterviewHeroCopy">
              <div className="eyebrow">GNSRL INTERVIEW · {formatLabel}</div>
              <h1>{entry.header}</h1>
              {entry.description && !descriptionIsBiography ? <div className="insightInterviewStandfirst managedRichText" dangerouslySetInnerHTML={{ __html: managedRichHtml(entry.description) }} /> : null}
              <div className="insightInterviewHeroMeta">
                <strong>{entry.author_name || "GNSRL guest"}</strong>
                {entry.author_role ? <span>{entry.author_role}</span> : null}
                <span>{dateLabel(entry.published_at)}{entry.duration_label ? ` · ${entry.duration_label}` : ""}</span>
              </div>
            </div>
          </div>
        </section>

        <main className="insightInterviewMain">
          <section className="insightInterviewStorySection">
            <div className="shell insightInterviewStoryGrid">
              <aside className="insightInterviewProfile">
                <div className="eyebrow">Meet The Guest</div>
                <div className="insightInterviewProfilePortrait" aria-label={`Portrait of ${entry.author_name || "the interview guest"}`}>
                  {entry.image_url ? <LoadingImage src={entry.image_url} alt={entry.author_name || entry.header} width={720} height={720} /> : <div className="insightInterviewImageFallback">GNSRL</div>}
                </div>
                <h2>{entry.author_name || "GNSRL guest"}</h2>
                {entry.author_role ? <p className="insightInterviewRole">{entry.author_role}</p> : null}
                {descriptionIsBiography ? <div className="insightInterviewBiography managedRichText" dangerouslySetInnerHTML={{ __html: managedRichHtml(entry.description) }} /> : null}
                <dl className="insightInterviewFacts">
                  <div><dt>Conversation</dt><dd>{interviewFormatLabel(entry.interview_format)}</dd></div>
                  {entry.interviewer_name ? <div><dt>Interviewed by</dt><dd>{entry.interviewer_name}</dd></div> : null}
                  {entry.topic ? <div><dt>Focus</dt><dd>{entry.topic}</dd></div> : null}
                  <div><dt>Published</dt><dd>{dateLabel(entry.published_at)}</dd></div>
                  {entry.duration_label ? <div><dt>Reading time</dt><dd>{entry.duration_label}</dd></div> : null}
                </dl>
                {entry.download_url ? <a className="button secondaryButton insightInterviewSource" download href={entry.download_url}>Download PDF</a> : null}
                {entry.external_url ? <a className="button secondaryButton insightInterviewSource" href={entry.external_url} target="_blank" rel="noopener noreferrer">{entry.interview_format === "video" ? "Watch the conversation" : "Open original source"}</a> : null}
              </aside>

              <article className="insightInterviewArticle">
                <div className="eyebrow">THE CONVERSATION</div>
                <h2>{entry.interview_format === "video" ? "Watch and explore the conversation." : "Ideas, experience and questions in conversation."}</h2>
                {entry.content ? <div className="insightDetailText insightInterviewContent insightWrittenQa managedRichText" dangerouslySetInnerHTML={{ __html: interviewContentHtml(entry.content, entry.interview_format === "q-and-a") }} /> : <p className="insightInterviewEmpty">The interview transcript will appear here when it is published.</p>}
              </article>
            </div>
          </section>
        </main>
        <CallToActionSection />
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="insightDetailPage">
      <section className="insightDetailHero">
        <SiteHeader />
        <div className="shell insightDetailHeading">
          <div className="eyebrow">{typeLabel}</div>
          <h1>{entry?.header ?? "Loading insight…"}</h1>
          {entry?.description ? <div className="managedRichText" dangerouslySetInnerHTML={{ __html: managedRichHtml(entry.description) }} /> : null}
        </div>
      </section>
      <main className="insightDetailBody shell">
        {entry?.image_url ? <LoadingImage src={entry.image_url} alt={entry.header} /> : null}
        {entry ? <div className="insightDetailMeta"><strong>{entry.author_name}</strong><span>{entry.author_role}</span><span>{entry.topic}</span><span>{entry.duration_label}</span></div> : null}
        {entry?.content ? <div className="insightDetailText managedRichText" dangerouslySetInnerHTML={{ __html: managedRichHtml(entry.content) }} /> : null}
        {entry?.download_url ? <a className="button secondaryButton" download href={entry.download_url}>Download PDF</a> : null}
        {entry?.external_url ? <a className="button primaryButton" href={entry.external_url} target="_blank" rel="noopener noreferrer">Open original source</a> : null}
      </main>
      <CallToActionSection />
      <SiteFooter />
    </div>
  );
};
