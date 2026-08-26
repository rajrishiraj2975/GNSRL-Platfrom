import { execute, rows, stringValue, withDatabaseTransaction } from "./database";
import { uniqueSlug } from "./adminContentRouteSupport";

export type FeedNewsItem = { title: string; url: string; summary: string; publishedAt: string; imageUrl: string };

const blockPattern = /<(item|entry)\b[\s\S]*?<\/\1>/gi;
const stripMarkup = (value: string) => value
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'")
  .replace(/\s+/g, " ").trim();
const element = (block: string, names: string[]) => {
  for (const name of names) {
    const match = block.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, "i"));
    if (match) return stripMarkup(match[1]);
  }
  return "";
};
const urlValue = (block: string) => {
  const href = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>(?:<\/link>)?/i)?.[1];
  return href || element(block, ["link", "guid", "id"]);
};
const imageValue = (block: string) => block.match(/<(?:media:content|media:thumbnail|enclosure)\b[^>]*(?:url|href)=["']([^"']+)["']/i)?.[1] || "";
const normalizedDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString().slice(0, 10) : date.toISOString().slice(0, 10);
};

export const parseInsightNewsFeed = (xml: string, feedUrl: string): FeedNewsItem[] => [...xml.matchAll(blockPattern)].flatMap((match) => {
  const block = match[0];
  const title = element(block, ["title"]);
  const rawUrl = urlValue(block);
  if (!title || !rawUrl) return [];
  try {
    const url = new URL(rawUrl, feedUrl);
    if (!["http:", "https:"].includes(url.protocol)) return [];
    return [{
      title: title.slice(0, 240),
      url: url.toString(),
      summary: element(block, ["description", "summary", "content:encoded", "content"]).slice(0, 20_000),
      publishedAt: normalizedDate(element(block, ["pubDate", "published", "updated", "dc:date"])),
      imageUrl: imageValue(block).slice(0, 500),
    }];
  } catch { return []; }
}).slice(0, 20);

export const processInsightNewsSources = async () => {
  const sources = await rows(
    `SELECT * FROM insight_news_sources WHERE is_active = 1 AND (
      last_fetched_at = '' OR datetime(last_fetched_at, '+' || fetch_interval_minutes || ' minutes') <= CURRENT_TIMESTAMP
    ) ORDER BY id`,
  );
  let imported = 0;
  let failed = 0;
  for (const source of sources) {
    const sourceId = Number(source.id);
    try {
      const response = await fetch(stringValue(source.feed_url), { headers: { Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" } });
      if (!response.ok) throw new Error(`Feed returned HTTP ${response.status}`);
      const items = parseInsightNewsFeed(await response.text(), stringValue(source.feed_url));
      let sourceImports = 0;
      await withDatabaseTransaction(async () => {
        for (const item of items) {
          const duplicate = await rows("SELECT id FROM content_entries WHERE kind = 'insight' AND news_origin = 'market' AND LOWER(external_url) = LOWER(?) LIMIT 1", [item.url]);
          if (duplicate.length) continue;
          await execute(
            `INSERT INTO content_entries(kind, slug, header, image_url, description, content, external_url, is_published,
              workflow_status, is_searchable, content_type, published_at, duration_label, topic, news_origin, source_name, news_source_id)
             VALUES ('insight', ?, ?, ?, ?, '', ?, 0, 'pending_approval', 0, 'news', ?, 'External article', ?, 'market', ?, ?)`,
            [await uniqueSlug(item.title), item.title, item.imageUrl, item.summary, item.url, item.publishedAt, stringValue(source.category), stringValue(source.name), sourceId],
          );
          sourceImports += 1;
        }
        await execute("UPDATE insight_news_sources SET last_fetched_at = CURRENT_TIMESTAMP, last_error = '', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [sourceId]);
        if (sourceImports) await execute(
          `INSERT INTO admin_audit_logs(actor_name, actor_email, action, area, summary, http_method, request_path, target_id)
           VALUES ('GNSRL System', '', 'Imported', 'Insight News Sources', ?, 'GET', 'cron/insights-news', ?)`,
          [`GNSRL System imported ${sourceImports} market-news candidate${sourceImports === 1 ? "" : "s"} from ${stringValue(source.name)} for editorial review.`, String(sourceId)],
        );
      });
      imported += sourceImports;
    } catch (reason) {
      failed += 1;
      await execute("UPDATE insight_news_sources SET last_fetched_at = CURRENT_TIMESTAMP, last_error = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [reason instanceof Error ? reason.message.slice(0, 500) : "Feed import failed", sourceId]);
    }
  }
  return { sources_checked: sources.length, imported, failed };
};
