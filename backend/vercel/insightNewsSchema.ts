import type { InStatement } from "@libsql/client/web";

export const insightNewsMigrationStatements: InStatement[] = [
  `CREATE TABLE IF NOT EXISTS insight_news_sources (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        feed_url TEXT NOT NULL UNIQUE COLLATE NOCASE,
        website_url TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT 'Research',
        is_active INTEGER NOT NULL DEFAULT 1,
        fetch_interval_minutes INTEGER NOT NULL DEFAULT 240,
        last_fetched_at TEXT NOT NULL DEFAULT '',
        last_error TEXT NOT NULL DEFAULT '',
        created_by INTEGER REFERENCES admin_users(id),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
  "DELETE FROM content_placements WHERE surface IN ('insights.latest', 'insights.conversation', 'insights.news')",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_market_insight_source_url ON content_entries(LOWER(external_url)) WHERE kind = 'insight' AND news_origin = 'market' AND TRIM(external_url) != ''",
  "CREATE INDEX IF NOT EXISTS idx_insight_news_origin ON content_entries(kind, content_type, news_origin, workflow_status, published_at DESC)",
];
