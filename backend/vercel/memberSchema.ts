import type { Client, InStatement } from "@libsql/client/web";

export const ensureMemberProfileColumns = async (client: Client) => {
  const existing = new Set((await client.execute("PRAGMA table_info(members)")).rows.map((row) => String(row.name)));
  const columns: Record<string, string> = {
    profile_image_url: "TEXT NOT NULL DEFAULT ''", gnsrl_role: "TEXT NOT NULL DEFAULT ''",
    short_bio: "TEXT NOT NULL DEFAULT ''", linkedin_url: "TEXT NOT NULL DEFAULT ''",
    show_on_about: "INTEGER NOT NULL DEFAULT 0", show_on_team: "INTEGER NOT NULL DEFAULT 0",
    display_order: "INTEGER NOT NULL DEFAULT 0", position_code: "TEXT NOT NULL DEFAULT ''",
    renewed_on: "TEXT", profile_status: "TEXT NOT NULL DEFAULT 'approved'",
    profile_draft_json: "TEXT NOT NULL DEFAULT ''", mobile: "TEXT NOT NULL DEFAULT ''",
    region: "TEXT NOT NULL DEFAULT ''", current_role: "TEXT NOT NULL DEFAULT ''",
    organization: "TEXT NOT NULL DEFAULT ''", pathway: "TEXT NOT NULL DEFAULT 'Membership'",
    research_domains_json: "TEXT NOT NULL DEFAULT '[]'", is_active: "INTEGER NOT NULL DEFAULT 1",
    deactivated_at: "TEXT", deactivation_reason: "TEXT NOT NULL DEFAULT ''",
    is_deleted: "INTEGER NOT NULL DEFAULT 0", deleted_at: "TEXT", deleted_by: "INTEGER",
  };
  for (const [name, definition] of Object.entries(columns)) {
    if (!existing.has(name)) await client.execute(`ALTER TABLE members ADD COLUMN ${name} ${definition}`);
  }
  await client.execute("CREATE INDEX IF NOT EXISTS idx_members_active_end_date ON members(is_active, end_date)");
  await client.execute("CREATE INDEX IF NOT EXISTS idx_members_deleted_end_date ON members(is_deleted, end_date)");
  await client.execute("CREATE INDEX IF NOT EXISTS idx_members_public_visibility ON members(show_on_about, show_on_team, display_order, is_active, is_deleted, end_date)");
};

export const migrateMemberPositionCodes = async (client: Client) => {
  const positioned = await client.execute("SELECT COUNT(*) AS total FROM members WHERE position_code <> ''");
  if (Number(positioned.rows[0]?.total ?? 0) === 0) return;
  const visible = await client.execute(
    "SELECT id, position_code, show_on_about, show_on_team FROM members WHERE is_deleted = 0 AND (position_code <> '' OR show_on_about = 1 OR show_on_team = 1) ORDER BY display_order ASC, id ASC",
  );
  const about = visible.rows.filter((member) => String(member.position_code ?? "").startsWith("A") || Boolean(Number(member.show_on_about ?? 0))).slice(0, 8);
  const aboutIds = new Set(about.map((member) => Number(member.id)));
  const teamOnly = visible.rows.filter((member) => (
    String(member.position_code ?? "").startsWith("T") || Boolean(Number(member.show_on_team ?? 0))
  ) && !aboutIds.has(Number(member.id)));
  const statements: InStatement[] = [
    { sql: "UPDATE members SET show_on_about = 0, show_on_team = 0, display_order = 0, position_code = ''", args: [] },
    ...about.map((member, index) => ({
      sql: "UPDATE members SET position_code = '', display_order = ?, show_on_about = 1, show_on_team = 1 WHERE id = ?",
      args: [index + 1, Number(member.id)],
    })),
    ...teamOnly.map((member, index) => ({
      sql: "UPDATE members SET position_code = '', display_order = ?, show_on_about = 0, show_on_team = 1 WHERE id = ?",
      args: [index + 1, Number(member.id)],
    })),
  ];
  await client.batch(statements, "write");
};
