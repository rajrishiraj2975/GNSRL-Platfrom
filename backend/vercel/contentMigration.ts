import type { Client } from "@libsql/client/web";

export const ensureContentColumns = async (client: Client) => {
  const existing = new Set((await client.execute("PRAGMA table_info(content_entries)")).rows.map((row) => String(row.name)));
  const columns: Record<string, string> = {
    content_type: "TEXT NOT NULL DEFAULT ''",
    interview_format: "TEXT NOT NULL DEFAULT ''",
    author_name: "TEXT NOT NULL DEFAULT ''",
    author_role: "TEXT NOT NULL DEFAULT ''",
    interviewer_name: "TEXT NOT NULL DEFAULT ''",
    published_at: "TEXT NOT NULL DEFAULT ''",
    duration_label: "TEXT NOT NULL DEFAULT ''",
    topic: "TEXT NOT NULL DEFAULT ''",
    is_featured: "INTEGER NOT NULL DEFAULT 0",
    display_order: "INTEGER NOT NULL DEFAULT 0",
    workflow_status: "TEXT NOT NULL DEFAULT 'live'",
    is_searchable: "INTEGER NOT NULL DEFAULT 1",
    scheduled_at: "TEXT NOT NULL DEFAULT ''",
    domains_json: "TEXT NOT NULL DEFAULT '[]'",
    publication_category_id: "INTEGER",
    publication_mode: "TEXT NOT NULL DEFAULT 'hosted'",
    document_url: "TEXT NOT NULL DEFAULT ''",
    doi: "TEXT NOT NULL DEFAULT ''",
    journal_title: "TEXT NOT NULL DEFAULT ''",
    volume: "TEXT NOT NULL DEFAULT ''",
    issue: "TEXT NOT NULL DEFAULT ''",
    page_range: "TEXT NOT NULL DEFAULT ''",
    license_label: "TEXT NOT NULL DEFAULT ''",
    peer_review_status: "TEXT NOT NULL DEFAULT ''",
    affiliations: "TEXT NOT NULL DEFAULT ''",
    authors_json: "TEXT NOT NULL DEFAULT '[]'",
    keywords_json: "TEXT NOT NULL DEFAULT '[]'",
    citation_text: "TEXT NOT NULL DEFAULT ''",
    data_availability: "TEXT NOT NULL DEFAULT ''",
    ethics_statement: "TEXT NOT NULL DEFAULT ''",
    author_contributions: "TEXT NOT NULL DEFAULT ''",
    funding_statement: "TEXT NOT NULL DEFAULT ''",
    conflict_statement: "TEXT NOT NULL DEFAULT ''",
    acknowledgements: "TEXT NOT NULL DEFAULT ''",
    references_html: "TEXT NOT NULL DEFAULT ''",
    preparation_status: "TEXT NOT NULL DEFAULT 'uploaded'",
    review_comment: "TEXT NOT NULL DEFAULT ''",
    news_origin: "TEXT NOT NULL DEFAULT 'gnsrl'",
    source_name: "TEXT NOT NULL DEFAULT ''",
    news_source_id: "INTEGER",
  };
  for (const [name, definition] of Object.entries(columns)) {
    if (!existing.has(name)) await client.execute(`ALTER TABLE content_entries ADD COLUMN ${name} ${definition}`);
  }
  await client.execute(
    "CREATE INDEX IF NOT EXISTS idx_content_insight_display ON content_entries(kind, is_published, is_featured, published_at, display_order)",
  );
  await client.execute(
    "CREATE INDEX IF NOT EXISTS idx_content_publication_category ON content_entries(publication_category_id)",
  );
};
