import { execute, firstRow, numberValue, rows, stringValue } from "./database";
import { ApiError, booleanValue, integerValue, json, optionalString, readJson, requiredString } from "./http";
import { authorizePermission } from "./security";

const checkedUrl = (value: unknown, label: string, required = true) => {
  const text = required ? requiredString(value, label, 8, 1000) : optionalString(value, 1000);
  if (!text) return "";
  try {
    const url = new URL(text);
    if (!["https:", "http:"].includes(url.protocol)) throw new Error("Unsupported protocol");
    return url.toString();
  } catch {
    throw new ApiError(422, `${label} must be a valid HTTP or HTTPS URL`);
  }
};

const sourceValues = (body: Record<string, unknown>) => ({
  name: requiredString(body.name, "Source name", 2, 180),
  feedUrl: checkedUrl(body.feed_url, "RSS or Atom feed URL"),
  websiteUrl: checkedUrl(body.website_url, "Website URL", false),
  category: optionalString(body.category, 80) || "Research",
  isActive: booleanValue(body.is_active, true),
  fetchIntervalMinutes: integerValue(body.fetch_interval_minutes, "Fetch interval", 60, 1440, 240),
});

const sourceView = (row: NonNullable<Awaited<ReturnType<typeof firstRow>>>) => ({
  id: numberValue(row.id),
  name: stringValue(row.name),
  feed_url: stringValue(row.feed_url),
  website_url: stringValue(row.website_url),
  category: stringValue(row.category),
  is_active: Boolean(numberValue(row.is_active)),
  fetch_interval_minutes: numberValue(row.fetch_interval_minutes),
  last_fetched_at: stringValue(row.last_fetched_at),
  last_error: stringValue(row.last_error),
});

export const handleAdminInsightNewsRoutes = async (request: Request, path: string) => {
  if (request.method === "GET" && path === "admin/insight-news-sources") {
    await authorizePermission(request, "content.insight.view");
    const values = await rows("SELECT * FROM insight_news_sources ORDER BY is_active DESC, name COLLATE NOCASE");
    return json(values.map(sourceView));
  }

  if (request.method === "POST" && path === "admin/insight-news-sources") {
    const user = await authorizePermission(request, "content.insight.manage_sources");
    const values = sourceValues(await readJson(request));
    const existing = await firstRow("SELECT id FROM insight_news_sources WHERE LOWER(feed_url) = LOWER(?)", [values.feedUrl]);
    if (existing) throw new ApiError(409, "This news feed is already configured");
    const result = await execute(
      `INSERT INTO insight_news_sources(name, feed_url, website_url, category, is_active, fetch_interval_minutes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [values.name, values.feedUrl, values.websiteUrl, values.category, values.isActive, values.fetchIntervalMinutes, user.id],
    );
    return json(sourceView((await firstRow("SELECT * FROM insight_news_sources WHERE id = ?", [Number(result.lastInsertRowid)]))!), 201);
  }

  const match = path.match(/^admin\/insight-news-sources\/(\d+)$/);
  if (request.method === "PUT" && match) {
    await authorizePermission(request, "content.insight.manage_sources");
    const id = Number(match[1]);
    if (!await firstRow("SELECT id FROM insight_news_sources WHERE id = ?", [id])) throw new ApiError(404, "News source not found");
    const values = sourceValues(await readJson(request));
    const duplicate = await firstRow("SELECT id FROM insight_news_sources WHERE LOWER(feed_url) = LOWER(?) AND id != ?", [values.feedUrl, id]);
    if (duplicate) throw new ApiError(409, "This news feed is already configured");
    await execute(
      `UPDATE insight_news_sources SET name = ?, feed_url = ?, website_url = ?, category = ?, is_active = ?,
       fetch_interval_minutes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [values.name, values.feedUrl, values.websiteUrl, values.category, values.isActive, values.fetchIntervalMinutes, id],
    );
    return json(sourceView((await firstRow("SELECT * FROM insight_news_sources WHERE id = ?", [id]))!));
  }

  if (request.method === "DELETE" && match) {
    await authorizePermission(request, "content.insight.manage_sources");
    const id = Number(match[1]);
    const result = await execute("UPDATE insight_news_sources SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id]);
    if (!result.rowsAffected) throw new ApiError(404, "News source not found");
    return json({ status: "deactivated", id });
  }

  return null;
};
