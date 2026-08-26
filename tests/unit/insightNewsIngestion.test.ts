import { describe, expect, test } from "vitest";
import { parseInsightNewsFeed } from "../../backend/vercel/insightNewsIngestion";

describe("market-news feed intake", () => {
  test("normalizes RSS and keeps only reviewable HTTP records", () => {
    const items = parseInsightNewsFeed(`<?xml version="1.0"?><rss><channel>
      <item><title><![CDATA[Responsible AI &amp; health]]></title><link>/research/ai</link><description><![CDATA[<p>Independent summary.</p>]]></description><pubDate>Tue, 25 Aug 2026 10:00:00 GMT</pubDate><media:content url="https://news.example/cover.jpg" /></item>
      <item><title>Unsafe item</title><link>javascript:alert(1)</link></item>
    </channel></rss>`, "https://news.example/feed.xml");
    expect(items).toEqual([expect.objectContaining({ title: "Responsible AI & health", url: "https://news.example/research/ai", summary: "Independent summary.", publishedAt: "2026-08-25", imageUrl: "https://news.example/cover.jpg" })]);
  });

  test("reads Atom links and supplies a stable review date", () => {
    const [item] = parseInsightNewsFeed(`<feed><entry><title>Neurotechnology update</title><link href="https://journal.example/item/1"/><summary>New evidence</summary></entry></feed>`, "https://journal.example/feed");
    expect(item).toMatchObject({ title: "Neurotechnology update", url: "https://journal.example/item/1", summary: "New evidence" });
    expect(item.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
