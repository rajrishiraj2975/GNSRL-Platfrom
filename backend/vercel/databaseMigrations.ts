import type { Client, InStatement } from "@libsql/client/web";
import { createHash } from "node:crypto";
import { isPermissionCode, permissionDefinition } from "@gnsrl/access-control";
import { bindConfiguredPrimarySuperAdmin, superAdminProtectionStatements } from "./modules/access/superAdminSchema";
import { backfillPermissionPrerequisites } from "./modules/access/permissionMigration";
import { insightNewsMigrationStatements } from "./insightNewsSchema";
import { ensureContentColumns } from "./contentMigration";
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

export const migrations: NumberedMigration[] = [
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
  {
    id: "0009",
    name: "encrypted-email-delivery-provider-settings",
    statements: [
      `CREATE TABLE IF NOT EXISTS email_delivery_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        provider TEXT NOT NULL DEFAULT 'resend' CHECK (provider IN (
          'resend', 'gmail', 'google_workspace', 'microsoft365', 'outlook', 'custom_smtp'
        )),
        smtp_host TEXT NOT NULL DEFAULT '',
        smtp_port INTEGER NOT NULL DEFAULT 587 CHECK (smtp_port BETWEEN 1 AND 65535),
        smtp_security TEXT NOT NULL DEFAULT 'starttls' CHECK (smtp_security IN ('tls', 'starttls')),
        smtp_username TEXT NOT NULL DEFAULT '',
        encrypted_credential TEXT NOT NULL DEFAULT '',
        verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified', 'verified', 'failed')),
        verified_at TEXT NOT NULL DEFAULT '',
        verification_error TEXT NOT NULL DEFAULT '',
        updated_by INTEGER REFERENCES admin_users(id),
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      "INSERT OR IGNORE INTO email_delivery_settings(id) VALUES (1)",
    ],
  },
  {
    id: "0010",
    name: "verified-active-email-delivery-provider",
    statements: [
      "ALTER TABLE email_delivery_settings ADD COLUMN candidate_fingerprint TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE email_delivery_settings ADD COLUMN verification_token TEXT NOT NULL DEFAULT ''",
      `CREATE TABLE IF NOT EXISTS email_delivery_active_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        provider TEXT NOT NULL CHECK (provider IN (
          'resend', 'gmail', 'google_workspace', 'microsoft365', 'outlook', 'custom_smtp'
        )),
        smtp_host TEXT NOT NULL,
        smtp_port INTEGER NOT NULL CHECK (smtp_port BETWEEN 1 AND 65535),
        smtp_security TEXT NOT NULL CHECK (smtp_security IN ('tls', 'starttls')),
        smtp_username TEXT NOT NULL,
        encrypted_credential TEXT NOT NULL CHECK (TRIM(encrypted_credential) != ''),
        active_fingerprint TEXT NOT NULL,
        candidate_updated_at TEXT NOT NULL,
        activated_by INTEGER REFERENCES admin_users(id),
        activated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `INSERT OR IGNORE INTO email_delivery_active_settings(
        id, provider, smtp_host, smtp_port, smtp_security, smtp_username,
        encrypted_credential, active_fingerprint, candidate_updated_at, activated_by
      ) SELECT 1, provider, smtp_host, smtp_port, smtp_security, smtp_username,
        encrypted_credential, candidate_fingerprint, updated_at, updated_by
        FROM email_delivery_settings WHERE id = 1 AND verification_status = 'verified'
          AND TRIM(encrypted_credential) != ''`,
    ],
  },
  { id: "0011", name: "provider-accepted-email-delivery-evidence", statements: ["ALTER TABLE email_delivery_logs ADD COLUMN accepted_at TEXT", "ALTER TABLE email_delivery_logs ADD COLUMN provider_message_id TEXT NOT NULL DEFAULT ''", "UPDATE email_delivery_logs SET status = 'accepted', accepted_at = COALESCE(accepted_at, sent_at) WHERE status = 'sent'"] },
  { id: "0012", name: "ordered-library-authors-and-affiliations", run: ensureContentColumns },
  {
    id: "0013",
    name: "repair-public-content-placement-sequences",
    statements: [
      `DELETE FROM content_placements
       WHERE NOT EXISTS (
         SELECT 1 FROM content_entries
         WHERE content_entries.id = content_placements.content_id
           AND content_entries.is_published = 1
           AND content_entries.is_searchable = 1
           AND content_entries.workflow_status IN ('live', 'record')
           AND (
             (content_entries.kind = 'publication' AND content_placements.surface IN ('library.current', 'library.latest'))
             OR (content_entries.kind = 'insight' AND content_placements.surface = 'insights.featured')
           )
       )`,
      `UPDATE content_placements
       SET position = position + 1000000, updated_at = CURRENT_TIMESTAMP`,
      `WITH ranked AS (
         SELECT id, ROW_NUMBER() OVER (PARTITION BY surface ORDER BY position, id) AS repaired_position
         FROM content_placements
       )
       UPDATE content_placements
       SET position = (SELECT repaired_position FROM ranked WHERE ranked.id = content_placements.id),
           updated_at = CURRENT_TIMESTAMP`,
    ],
  },
  {
    id: "0014",
    name: "synchronize-active-delivery-system-sender",
    statements: [
      `UPDATE system_email_settings
       SET sender_email = LOWER(TRIM((SELECT smtp_username FROM email_delivery_active_settings WHERE id = 1))),
           updated_by = (SELECT activated_by FROM email_delivery_active_settings WHERE id = 1),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 1 AND EXISTS (
         SELECT 1 FROM email_delivery_active_settings
         WHERE id = 1 AND TRIM(smtp_username) LIKE '%_@_%._%'
       )`,
      `UPDATE email_message_templates
       SET sender_email = LOWER(TRIM((SELECT smtp_username FROM email_delivery_active_settings WHERE id = 1))),
           updated_at = CURRENT_TIMESTAMP
       WHERE EXISTS (
         SELECT 1 FROM email_delivery_active_settings
         WHERE id = 1 AND TRIM(smtp_username) LIKE '%_@_%._%'
       )`,
      `UPDATE email_delivery_logs
       SET sender_email = LOWER(TRIM((SELECT smtp_username FROM email_delivery_active_settings WHERE id = 1)))
       WHERE status IN ('queued', 'scheduled', 'failed') AND EXISTS (
         SELECT 1 FROM email_delivery_active_settings
         WHERE id = 1 AND TRIM(smtp_username) LIKE '%_@_%._%'
       )`,
    ],
  },
  {
    id: "0015",
    name: "enforce-four-document-library-showcases",
    statements: [
      `DELETE FROM content_placements
       WHERE id IN (
         SELECT id FROM (
           SELECT id,
             ROW_NUMBER() OVER (PARTITION BY surface ORDER BY position, id) AS section_rank
           FROM content_placements
           WHERE surface IN ('library.current', 'library.latest')
         ) AS ranked
         WHERE section_rank > 4
       )`,
      `UPDATE content_placements
       SET position = position + 1000000, updated_at = CURRENT_TIMESTAMP
       WHERE surface IN ('library.current', 'library.latest')`,
      `WITH ranked AS (
         SELECT id, ROW_NUMBER() OVER (PARTITION BY surface ORDER BY position, id) AS repaired_position
         FROM content_placements
         WHERE surface IN ('library.current', 'library.latest')
       )
       UPDATE content_placements
       SET position = (SELECT repaired_position FROM ranked WHERE ranked.id = content_placements.id),
           updated_at = CURRENT_TIMESTAMP
       WHERE id IN (SELECT id FROM ranked)`,
    ],
  },
  {
    id: "0016",
    name: "deliver-membership-deactivation-email-immediately",
    statements: [
      `UPDATE email_message_templates
       SET delay_minutes = 0, updated_at = CURRENT_TIMESTAMP
       WHERE message_type = 'membership_deactivated' AND delay_minutes != 0`,
      `UPDATE email_delivery_logs
       SET status = 'queued', scheduled_for = CURRENT_TIMESTAMP, error_message = ''
       WHERE status = 'scheduled' AND template_id IN (
         SELECT id FROM email_message_templates WHERE message_type = 'membership_deactivated'
       )`,
    ],
  },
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
