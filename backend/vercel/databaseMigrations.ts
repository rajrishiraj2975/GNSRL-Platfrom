import type { Client, InStatement } from "@libsql/client/web";
import { createHash } from "node:crypto";
import { isPermissionCode, permissionDefinition } from "@gnsrl/access-control";
import { bindConfiguredPrimarySuperAdmin, superAdminProtectionStatements } from "./modules/access/superAdminSchema";
import { backfillPermissionPrerequisites } from "./modules/access/permissionMigration";
import { insightNewsMigrationStatements } from "./insightNewsSchema";
const ensureContentColumns = async (client: Client) => {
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

const ensureRoleColumns = async (client: Client) => {
  const existing = new Set((await client.execute("PRAGMA table_info(roles)")).rows.map((row) => String(row.name)));
  const columns: Record<string, string> = {
    permissions_json: "TEXT NOT NULL DEFAULT '[]'",
    approval_scopes_json: "TEXT NOT NULL DEFAULT '[]'",
    max_assignments: "INTEGER NOT NULL DEFAULT 0",
    is_deleted: "INTEGER NOT NULL DEFAULT 0",
  };
  for (const [name, definition] of Object.entries(columns)) {
    if (!existing.has(name)) await client.execute(`ALTER TABLE roles ADD COLUMN ${name} ${definition}`);
  }
};

const ensureAdminWorkflowColumns = async (client: Client) => {
  const definitions: Record<string, Record<string, string>> = {
    membership_requests: {
      review_notes: "TEXT NOT NULL DEFAULT ''",
      section_reviews_json: "TEXT NOT NULL DEFAULT '{}'",
      is_deleted: "INTEGER NOT NULL DEFAULT 0",
      deletion_reason: "TEXT NOT NULL DEFAULT ''",
      deleted_at: "TEXT",
      deleted_by: "INTEGER",
    },
    contact_enquiries: { reply_text: "TEXT NOT NULL DEFAULT ''", replied_at: "TEXT" },
    partnership_settings: { categories_json: "TEXT NOT NULL DEFAULT '[]'" },
  };
  for (const [table, columns] of Object.entries(definitions)) {
    const existing = new Set((await client.execute(`PRAGMA table_info(${table})`)).rows.map((row) => String(row.name)));
    for (const [name, definition] of Object.entries(columns)) {
      if (!existing.has(name)) await client.execute(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
    }
  }
};

const ensureAdminIdentityColumns = async (client: Client) => {
  const existing = new Set((await client.execute("PRAGMA table_info(admin_users)")).rows.map((row) => String(row.name)));
  const columns: Record<string, string> = {
    full_name: "TEXT NOT NULL DEFAULT ''",
    display_name: "TEXT NOT NULL DEFAULT ''",
    mobile: "TEXT NOT NULL DEFAULT ''",
    secondary_email: "TEXT NOT NULL DEFAULT ''",
    is_super_admin: "INTEGER NOT NULL DEFAULT 0",
  };
  for (const [name, definition] of Object.entries(columns)) {
    if (!existing.has(name)) await client.execute(`ALTER TABLE admin_users ADD COLUMN ${name} ${definition}`);
  }
};

const ensureEmailMessageColumns = async (client: Client) => {
  const existing = new Set((await client.execute("PRAGMA table_info(email_message_templates)")).rows.map((row) => String(row.name)));
  const templateColumns = {
    send_automatically: "INTEGER NOT NULL DEFAULT 1",
    sender_email: "TEXT NOT NULL DEFAULT ''",
    delay_minutes: "INTEGER NOT NULL DEFAULT 0",
    renewal_notice_days: "INTEGER NOT NULL DEFAULT 30",
    renewal_frequency_days: "INTEGER NOT NULL DEFAULT 3",
  };
  for (const [name, definition] of Object.entries(templateColumns)) {
    if (!existing.has(name)) await client.execute(`ALTER TABLE email_message_templates ADD COLUMN ${name} ${definition}`);
  }
  await client.execute(
    "UPDATE email_message_templates SET delay_minutes = 0, renewal_notice_days = CASE WHEN renewal_notice_days IN (30, 45, 60) THEN renewal_notice_days ELSE 30 END, renewal_frequency_days = CASE WHEN renewal_frequency_days IN (1, 3, 5) THEN renewal_frequency_days ELSE 3 END WHERE message_type = 'membership_renewal'",
  );
  const purposeExisting = new Set((await client.execute("PRAGMA table_info(email_message_purposes)")).rows.map((row) => String(row.name)));
  if (!purposeExisting.has("is_deleted")) {
    await client.execute("ALTER TABLE email_message_purposes ADD COLUMN is_deleted INTEGER NOT NULL DEFAULT 0");
  }
  const deliveryExisting = new Set((await client.execute("PRAGMA table_info(email_delivery_logs)")).rows.map((row) => String(row.name)));
  const deliveryColumns = {
    sender_email: "TEXT NOT NULL DEFAULT ''",
    content: "TEXT NOT NULL DEFAULT ''",
    scheduled_for: "TEXT",
    sent_at: "TEXT",
  };
  for (const [name, definition] of Object.entries(deliveryColumns)) {
    if (!deliveryExisting.has(name)) await client.execute(`ALTER TABLE email_delivery_logs ADD COLUMN ${name} ${definition}`);
  }
};

export const runOperationalMigrations = async (client: Client) => {
  await ensureContentColumns(client);
  await ensureRoleColumns(client);
  await ensureAdminWorkflowColumns(client);
  await ensureAdminIdentityColumns(client);
  await ensureEmailMessageColumns(client);
};

type NumberedMigration = {
  id: string;
  name: string;
  statements?: InStatement[];
  run?: (client: Client) => Promise<void>;
};

const v35WorkflowStatements: InStatement[] = [
  `CREATE TABLE IF NOT EXISTS membership_renewals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    member_id INTEGER NOT NULL REFERENCES members(id),
    status TEXT NOT NULL DEFAULT 'due_soon' CHECK (status IN ('due_soon', 'awaiting_payment', 'ready', 'completed', 'cancelled')),
    version INTEGER NOT NULL DEFAULT 1,
    previous_case_id INTEGER REFERENCES membership_renewals(id),
    previous_start_date TEXT NOT NULL,
    previous_end_date TEXT NOT NULL,
    renewal_start_date TEXT NOT NULL,
    renewal_end_date TEXT NOT NULL,
    tenure_months INTEGER NOT NULL,
    payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'waived')),
    notes TEXT NOT NULL DEFAULT '',
    started_by INTEGER NOT NULL REFERENCES admin_users(id),
    started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_by INTEGER REFERENCES admin_users(id),
    completed_at TEXT,
    cancelled_by INTEGER REFERENCES admin_users(id),
    cancelled_at TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_renewals_one_open_per_member
    ON membership_renewals(member_id) WHERE status IN ('due_soon', 'awaiting_payment', 'ready')`,
  `CREATE INDEX IF NOT EXISTS idx_renewals_status_updated
    ON membership_renewals(status, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS membership_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    renewal_id INTEGER NOT NULL REFERENCES membership_renewals(id),
    payment_status TEXT NOT NULL CHECK (payment_status IN ('pending', 'paid', 'waived')),
    amount_minor INTEGER NOT NULL DEFAULT 0 CHECK (amount_minor >= 0),
    currency TEXT NOT NULL DEFAULT 'INR',
    payment_method TEXT NOT NULL DEFAULT '',
    payment_reference TEXT NOT NULL DEFAULT '',
    receipt_number TEXT NOT NULL DEFAULT '',
    paid_at TEXT NOT NULL DEFAULT '',
    waiver_reason TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    proof_document_url TEXT NOT NULL DEFAULT '',
    recorded_by INTEGER NOT NULL REFERENCES admin_users(id),
    recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_membership_payments_renewal
    ON membership_payments(renewal_id, recorded_at DESC)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_membership_payment_reference
    ON membership_payments(LOWER(payment_reference))
    WHERE payment_status = 'paid' AND TRIM(payment_reference) != ''`,
  `CREATE TABLE IF NOT EXISTS membership_payment_adjustments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    payment_id INTEGER NOT NULL REFERENCES membership_payments(id),
    adjustment_kind TEXT NOT NULL CHECK (adjustment_kind IN ('correction', 'refund', 'reversal')),
    amount_delta_minor INTEGER NOT NULL CHECK (amount_delta_minor != 0),
    reason TEXT NOT NULL,
    reference TEXT NOT NULL DEFAULT '',
    recorded_by INTEGER NOT NULL REFERENCES admin_users(id),
    recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_payment_adjustments_payment
    ON membership_payment_adjustments(payment_id, recorded_at, id)`,
  `CREATE TABLE IF NOT EXISTS content_placements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content_id INTEGER NOT NULL REFERENCES content_entries(id) ON DELETE CASCADE,
    surface TEXT NOT NULL CHECK (surface IN (
      'library.current', 'library.latest', 'insights.featured',
      'insights.latest', 'insights.explore', 'insights.conversation', 'insights.news'
    )),
    position INTEGER NOT NULL CHECK (position > 0),
    created_by INTEGER REFERENCES admin_users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(surface, position),
    UNIQUE(content_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_content_placements_surface
    ON content_placements(surface, position)`,
  `CREATE TABLE IF NOT EXISTS system_email_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    sender_name TEXT NOT NULL DEFAULT 'GNSRL',
    sender_email TEXT NOT NULL DEFAULT '',
    reply_to_email TEXT NOT NULL DEFAULT '',
    updated_by INTEGER REFERENCES admin_users(id),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `INSERT OR IGNORE INTO system_email_settings(id) VALUES (1)`,
  `CREATE TABLE IF NOT EXISTS outbox_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_key TEXT NOT NULL UNIQUE,
    event_type TEXT NOT NULL,
    aggregate_type TEXT NOT NULL,
    aggregate_id TEXT NOT NULL,
    payload_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
    attempt_count INTEGER NOT NULL DEFAULT 0,
    available_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    locked_at TEXT,
    processed_at TEXT,
    last_error TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_outbox_due
    ON outbox_events(status, available_at, id)`,
  `CREATE TABLE IF NOT EXISTS admin_invitations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
    expires_at TEXT NOT NULL,
    created_by INTEGER NOT NULL REFERENCES admin_users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    accepted_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_admin_invitations_user_status
    ON admin_invitations(user_id, status, expires_at)`,
  `CREATE TABLE IF NOT EXISTS audit_archives (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    download_token_hash TEXT NOT NULL UNIQUE,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL DEFAULT 'application/zip',
    byte_size INTEGER NOT NULL,
    content_base64 TEXT NOT NULL,
    record_count INTEGER NOT NULL,
    created_by INTEGER NOT NULL REFERENCES admin_users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_audit_archives_expiry
    ON audit_archives(expires_at)`,
  "ALTER TABLE admin_users ADD COLUMN sa_slot TEXT NOT NULL DEFAULT 'none' CHECK (sa_slot IN ('none', 'primary', 'secondary'))",
  "ALTER TABLE admin_users ADD COLUMN force_password_change INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE admin_users ADD COLUMN invitation_status TEXT NOT NULL DEFAULT 'active' CHECK (invitation_status IN ('pending', 'active', 'revoked'))",
  "ALTER TABLE admin_users ADD COLUMN primary_email_verified INTEGER NOT NULL DEFAULT 1",
  "UPDATE admin_users SET is_active = 0, invitation_status = 'revoked' WHERE is_super_admin = 0 AND NOT EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = admin_users.id)",
  "ALTER TABLE admin_audit_logs ADD COLUMN actor_timezone TEXT NOT NULL DEFAULT 'UTC'",
  "ALTER TABLE admin_audit_logs ADD COLUMN event_key TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE email_delivery_logs ADD COLUMN idempotency_key TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE email_delivery_logs ADD COLUMN attachments_json TEXT NOT NULL DEFAULT '[]'",
  "ALTER TABLE email_delivery_logs ADD COLUMN reply_to_email TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE email_delivery_logs ADD COLUMN attempt_count INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE email_delivery_logs ADD COLUMN last_attempt_at TEXT",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_email_delivery_idempotency ON email_delivery_logs(idempotency_key) WHERE idempotency_key != ''",
  "UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE ended_at IS NULL AND id NOT IN (SELECT MAX(id) FROM admin_sessions WHERE ended_at IS NULL GROUP BY user_id)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_one_open_session ON admin_sessions(user_id) WHERE ended_at IS NULL",
  "UPDATE admin_users SET sa_slot = 'primary' WHERE id = (SELECT id FROM admin_users WHERE is_super_admin = 1 ORDER BY datetime(created_at), id LIMIT 1) AND NOT EXISTS (SELECT 1 FROM admin_users WHERE sa_slot = 'primary')",
  "UPDATE admin_users SET sa_slot = 'secondary' WHERE id = (SELECT id FROM admin_users WHERE is_super_admin = 1 AND sa_slot != 'primary' ORDER BY datetime(created_at), id LIMIT 1) AND NOT EXISTS (SELECT 1 FROM admin_users WHERE sa_slot = 'secondary')",
  "UPDATE admin_users SET is_super_admin = 0 WHERE is_super_admin = 1 AND sa_slot = 'none'",
  "UPDATE admin_users SET force_password_change = 1 WHERE sa_slot = 'primary'",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_primary_sa ON admin_users(sa_slot) WHERE sa_slot = 'primary'",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_secondary_sa ON admin_users(sa_slot) WHERE sa_slot = 'secondary'",
  `CREATE TRIGGER IF NOT EXISTS prevent_third_super_admin_insert
    BEFORE INSERT ON admin_users WHEN NEW.is_super_admin = 1
    AND (SELECT COUNT(*) FROM admin_users WHERE is_super_admin = 1) >= 2
    BEGIN SELECT RAISE(ABORT, 'The system permits no more than two Super Admins'); END`,
  `CREATE TRIGGER IF NOT EXISTS prevent_third_super_admin_update
    BEFORE UPDATE OF is_super_admin ON admin_users WHEN NEW.is_super_admin = 1 AND OLD.is_super_admin = 0
    AND (SELECT COUNT(*) FROM admin_users WHERE is_super_admin = 1) >= 2
    BEGIN SELECT RAISE(ABORT, 'The system permits no more than two Super Admins'); END`,
];

const migrationChecksum = (migration: NumberedMigration) => createHash("sha256")
  .update(JSON.stringify({ id: migration.id, name: migration.name, statements: migration.statements ?? [] }))
  .digest("hex");

const legacyPermissionMap: Record<string, readonly string[]> = {
  membershipRequests: ["membership.application.view", "membership.application.review", "membership.application.decide"],
  members: ["membership.member.edit", "membership.member.change_email", "membership.member.change_status", "membership.renewal.view", "membership.renewal.start", "membership.renewal.record_payment", "membership.renewal.complete", "membership.renewal.correct_payment", "membership.renewal.cancel"],
  membershipForm: ["membership.application.view"],
  membershipId: ["membership.application.view"],
  passwordResets: ["membership.application.review"],
  programs: ["content.program.view", "content.program.create_edit", "content.program.submit"],
  publications: ["content.library.view", "content.library.create_edit", "content.library.submit"],
  insights: ["content.insight.view", "content.insight.create_edit", "content.insight.submit"],
  partners: ["website.settings.edit"],
  contactEnquiries: ["contact.enquiry.view", "contact.enquiry.reply", "contact.enquiry.change_status"],
  contact: ["contact.details.edit"],
  emailMessages: ["notifications.email.view", "notifications.template.edit", "notifications.flow.control", "notifications.delivery.view", "notifications.delivery.retry"],
  social: ["website.social.edit"],
  legal: ["website.legal.edit"],
  settings: ["website.settings.edit"],
};

const approvalPermissionMap: Record<string, readonly string[]> = {
  membership: ["membership.application.view", "membership.application.review", "membership.application.decide"],
  programs: ["content.program.view", "content.program.approve", "content.program.publish", "content.program.manage_placement", "content.program.unpublish", "content.program.delete_restore"],
  publications: ["content.library.view", "content.library.approve", "content.library.publish", "content.library.manage_placement", "content.library.unpublish", "content.library.delete_restore"],
  insights: ["content.insight.view", "content.insight.approve", "content.insight.publish", "content.insight.manage_placement", "content.insight.unpublish", "content.insight.delete_restore"],
  member_profiles: ["membership.member.edit"],
  password_resets: ["membership.application.review"],
};

const parseStringArray = (value: unknown) => {
  try { const parsed = JSON.parse(String(value ?? "[]")); return Array.isArray(parsed) ? parsed.map(String) : []; }
  catch { return []; }
};

const migrateLegacyRolePermissions = async (client: Client) => {
  const roleRows = (await client.execute("SELECT id, permissions_json, approval_scopes_json FROM roles")).rows;
  for (const role of roleRows) {
    const next = new Set<string>();
    for (const value of parseStringArray(role.permissions_json)) {
      if (isPermissionCode(value) && permissionDefinition(value).delegable) next.add(value);
      for (const mapped of legacyPermissionMap[value] ?? []) next.add(mapped);
    }
    for (const scope of parseStringArray(role.approval_scopes_json)) {
      for (const mapped of approvalPermissionMap[scope] ?? []) next.add(mapped);
    }
    await client.execute({
      sql: "UPDATE roles SET permissions_json = ? WHERE id = ?",
      args: [JSON.stringify([...next]), Number(role.id)],
    });
  }
};

const migrations: NumberedMigration[] = [
  {
    id: "0001",
    name: "legacy-operational-compatibility",
    run: runOperationalMigrations,
  },
  {
    id: "0002",
    name: "v3.5-workflows-and-module-ownership",
    statements: v35WorkflowStatements,
  },
  {
    id: "0003",
    name: "stable-permission-code-backfill",
    run: migrateLegacyRolePermissions,
  },
  {
    id: "0004",
    name: "admin-invitation-only-access-enforcement",
    statements: [
      `UPDATE admin_invitations SET status = 'revoked'
       WHERE status = 'pending' AND id NOT IN (
         SELECT MAX(id) FROM admin_invitations WHERE status = 'pending' GROUP BY user_id
       )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_one_pending_invitation
       ON admin_invitations(user_id) WHERE status = 'pending'`,
      `UPDATE admin_users SET is_active = 0, invitation_status = 'revoked', force_password_change = 0
       WHERE is_super_admin = 0 AND NOT EXISTS (
         SELECT 1 FROM user_roles JOIN roles ON roles.id = user_roles.role_id
         WHERE user_roles.user_id = admin_users.id AND roles.is_deleted = 0
      )`,
    ],
  },
  {
    id: "0005",
    name: "protected-super-admin-identity",
    run: bindConfiguredPrimarySuperAdmin,
    statements: [...superAdminProtectionStatements],
  },
  {
    id: "0006",
    name: "permission-page-authority-backfill",
    run: backfillPermissionPrerequisites,
  },
  {
    id: "0007",
    name: "retire-insight-explore-placement",
    statements: ["DELETE FROM content_placements WHERE surface = 'insights.explore'"],
  },
  { id: "0008", name: "insight-news-origins-and-source-review", run: ensureContentColumns, statements: insightNewsMigrationStatements },
];

/**
 * Applies immutable, ordered migrations exactly once. Existing v3.4 installations
 * are adopted by 0001 before the v3.5 tables and constraints are added by 0002.
 */
export const runNumberedMigrations = async (client: Client) => {
  await client.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    checksum TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const appliedRows = (await client.execute("SELECT id, checksum FROM schema_migrations")).rows;
  const applied = new Map(appliedRows.map((row) => [String(row.id), String(row.checksum)]));
  for (const migration of migrations) {
    const checksum = migrationChecksum(migration);
    const existingChecksum = applied.get(migration.id);
    if (existingChecksum) {
      if (existingChecksum !== checksum) throw new Error(`Database migration ${migration.id} was changed after it was applied.`);
      continue;
    }
    if (migration.run) await migration.run(client);
    const statements = [
      ...(migration.statements ?? []),
      {
        sql: "INSERT INTO schema_migrations(id, name, checksum) VALUES (?, ?, ?)",
        args: [migration.id, migration.name, checksum],
      },
    ];
    await client.batch(statements, "write");
  }
};
