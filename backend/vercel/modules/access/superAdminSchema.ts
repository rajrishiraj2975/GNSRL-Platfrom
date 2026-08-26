import type { Client, InStatement } from "@libsql/client/web";

/** One-time deployment binding; later Primary changes are protected by the triggers below. */
export const bindConfiguredPrimarySuperAdmin = async (client: Client) => {
  const configuredEmail = (process.env.GNSRL_PRIMARY_SUPER_ADMIN_EMAIL
    || process.env.GNSRL_BOOTSTRAP_ADMIN_EMAIL
    || "").trim().toLowerCase();
  if (!configuredEmail) return;
  const candidate = (await client.execute({
    sql: "SELECT id, sa_slot FROM admin_users WHERE LOWER(username) = LOWER(?) OR LOWER(secondary_email) = LOWER(?) LIMIT 1",
    args: [configuredEmail, configuredEmail],
  })).rows[0];
  const current = (await client.execute("SELECT id FROM admin_users WHERE sa_slot = 'primary' LIMIT 1")).rows[0];
  if (!candidate) {
    if (current) throw new Error("The configured Primary Super Admin E-mail does not match an existing Admin identity.");
    return; // A fresh database is bound by the bootstrap seed after migrations.
  }
  if (String(candidate.id) === String(current?.id ?? "")) return;
  await client.batch([
    { sql: "UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE user_id IN (SELECT id FROM admin_users WHERE is_super_admin = 1 OR id = ?) AND ended_at IS NULL", args: [candidate.id] },
    { sql: "UPDATE admin_users SET is_super_admin = 0, sa_slot = 'none' WHERE id != ? AND is_super_admin = 1", args: [candidate.id] },
    { sql: "UPDATE admin_users SET is_super_admin = 1, sa_slot = 'primary', is_active = 1, invitation_status = 'active', primary_email_verified = 1, force_password_change = 1 WHERE id = ?", args: [candidate.id] },
  ], "write");
};

/** Add these immutable statements to the numbered access-module migration. */
export const superAdminProtectionStatements: readonly InStatement[] = [
  "UPDATE admin_users SET force_password_change = 1 WHERE sa_slot = 'primary' AND invitation_status = 'active'",
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_secondary_email_unique
    ON admin_users(LOWER(secondary_email)) WHERE TRIM(secondary_email) != ''`,
  `CREATE TRIGGER IF NOT EXISTS require_super_admin_slot_insert
    BEFORE INSERT ON admin_users
    WHEN (NEW.is_super_admin = 1 AND NEW.sa_slot = 'none')
      OR (NEW.is_super_admin = 0 AND NEW.sa_slot != 'none')
    BEGIN SELECT RAISE(ABORT, 'Super Admin status must use a protected slot'); END`,
  `CREATE TRIGGER IF NOT EXISTS require_super_admin_slot_update
    BEFORE UPDATE OF is_super_admin, sa_slot ON admin_users
    WHEN (NEW.is_super_admin = 1 AND NEW.sa_slot = 'none')
      OR (NEW.is_super_admin = 0 AND NEW.sa_slot != 'none')
    BEGIN SELECT RAISE(ABORT, 'Super Admin status must use a protected slot'); END`,
  `CREATE TRIGGER IF NOT EXISTS protect_primary_sa_update
    BEFORE UPDATE OF is_super_admin, is_active, sa_slot ON admin_users
    WHEN OLD.sa_slot = 'primary'
      AND (NEW.sa_slot != 'primary' OR NEW.is_super_admin != 1 OR NEW.is_active != 1)
    BEGIN SELECT RAISE(ABORT, 'The protected Primary Super Admin cannot be demoted or deactivated'); END`,
  `CREATE TRIGGER IF NOT EXISTS protect_primary_sa_delete
    BEFORE DELETE ON admin_users WHEN OLD.sa_slot = 'primary'
    BEGIN SELECT RAISE(ABORT, 'The protected Primary Super Admin cannot be deleted'); END`,
  `CREATE TRIGGER IF NOT EXISTS prevent_login_email_collision_insert
    BEFORE INSERT ON admin_users
    WHEN (TRIM(NEW.secondary_email) != '' AND LOWER(NEW.username) = LOWER(NEW.secondary_email))
      OR EXISTS (SELECT 1 FROM admin_users WHERE
        LOWER(username) = LOWER(NEW.username)
        OR (TRIM(NEW.secondary_email) != '' AND LOWER(username) = LOWER(NEW.secondary_email))
        OR (TRIM(secondary_email) != '' AND LOWER(secondary_email) = LOWER(NEW.username))
        OR (TRIM(NEW.secondary_email) != '' AND TRIM(secondary_email) != '' AND LOWER(secondary_email) = LOWER(NEW.secondary_email)))
    BEGIN SELECT RAISE(ABORT, 'Admin login E-mail addresses must be globally unique'); END`,
  `CREATE TRIGGER IF NOT EXISTS prevent_login_email_collision_update
    BEFORE UPDATE OF username, secondary_email ON admin_users
    WHEN (TRIM(NEW.secondary_email) != '' AND LOWER(NEW.username) = LOWER(NEW.secondary_email))
      OR EXISTS (SELECT 1 FROM admin_users WHERE id != NEW.id AND (
        LOWER(username) = LOWER(NEW.username)
        OR (TRIM(NEW.secondary_email) != '' AND LOWER(username) = LOWER(NEW.secondary_email))
        OR (TRIM(secondary_email) != '' AND LOWER(secondary_email) = LOWER(NEW.username))
        OR (TRIM(NEW.secondary_email) != '' AND TRIM(secondary_email) != '' AND LOWER(secondary_email) = LOWER(NEW.secondary_email))))
    BEGIN SELECT RAISE(ABORT, 'Admin login E-mail addresses must be globally unique'); END`,
];
