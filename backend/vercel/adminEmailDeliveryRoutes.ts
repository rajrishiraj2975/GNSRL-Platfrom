import { randomUUID } from "node:crypto";
import type { InStatement, Row } from "@libsql/client/web";
import { execute, withDatabaseTransaction } from "./database";
import { ApiError, emailValue, json, readJson } from "./http";
import { authorizePermission, type AuthorizedUser } from "./security";
import { executeAuditedMutation } from "./transactionalEvents";
import {
  activeEmailDeliverySettingsRow,
  candidateEmailDeliverySnapshot,
  decryptEmailCredential,
  emailDeliverySettingsRow,
  emailDeliverySettingsView,
  encryptEmailCredential,
  normalizeEmailDeliverySettings,
  type EmailDeliveryCandidateSnapshot,
  type EmailDeliveryProvider,
} from "./emailDeliverySettings";
import {
  safeProviderVerificationError,
  verifyConfiguredEmailProvider,
} from "./emailDeliveryProvider";

type NormalizedSettings = ReturnType<typeof normalizeEmailDeliverySettings>;
const rowText = (row: Row, key: string) => String(row[key] ?? "");
const rowPort = (row: Row) => Number(row.smtp_port ?? 0);
const actorName = (user: AuthorizedUser) => user.full_name.trim() || user.username;

const safeView = async () => emailDeliverySettingsView(
  await emailDeliverySettingsRow(),
  await activeEmailDeliverySettingsRow(),
);

const existingPlainCredential = (row: Row) => {
  const encrypted = rowText(row, "encrypted_credential");
  if (encrypted) {
    try { return decryptEmailCredential(encrypted); }
    catch { return undefined; }
  }
  return (rowText(row, "provider") || "resend") === "resend" ? process.env.RESEND_API_KEY?.trim() ?? "" : "";
};

const hasEffectiveCredential = (row: Row) => Boolean(
  rowText(row, "encrypted_credential")
  || ((rowText(row, "provider") || "resend") === "resend" && process.env.RESEND_API_KEY?.trim()),
);

const configChanged = (row: Row, value: NormalizedSettings) => (
  rowText(row, "provider") !== value.provider
  || rowText(row, "smtp_host") !== value.host
  || rowPort(row) !== value.port
  || rowText(row, "smtp_security") !== value.security
  || rowText(row, "smtp_username") !== value.username
);

const candidateRow = (row: Row, value: NormalizedSettings, encrypted: string) => ({
  ...row,
  provider: value.provider,
  smtp_host: value.host,
  smtp_port: value.port,
  smtp_security: value.security,
  smtp_username: value.username,
  encrypted_credential: encrypted,
}) as Row;

const candidateUpdate = (
  row: Row,
  value: NormalizedSettings,
  encrypted: string,
  fingerprint: string,
  resetVerification: boolean,
  userId: number,
): InStatement => ({
  sql: `UPDATE email_delivery_settings SET provider = ?, smtp_host = ?, smtp_port = ?,
    smtp_security = ?, smtp_username = ?, encrypted_credential = ?, candidate_fingerprint = ?,
    verification_status = ?, verified_at = ?, verification_error = ?, verification_token = ?,
    updated_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1`,
  args: [
    value.provider, value.host, value.port, value.security, value.username, encrypted, fingerprint,
    resetVerification ? "unverified" : rowText(row, "verification_status"),
    resetVerification ? "" : rowText(row, "verified_at"),
    resetVerification ? "" : rowText(row, "verification_error"),
    resetVerification ? "" : rowText(row, "verification_token"),
    userId,
  ],
});

const saveSettings = async (request: Request, path: string) => {
  const current = await authorizePermission(request, "notifications.sender.configure");
  const row = await emailDeliverySettingsRow();
  if (!row) throw new ApiError(503, "E-mail delivery configuration is unavailable");
  const value = normalizeEmailDeliverySettings(await readJson(request));
  const previousProvider = rowText(row, "provider") || "resend";
  if (!value.credential && value.provider !== previousProvider) {
    throw new ApiError(422, "Enter the credential for the newly selected E-mail provider");
  }
  if (!value.credential && !hasEffectiveCredential(row)) {
    throw new ApiError(422, "Enter the credential for the E-mail delivery provider");
  }
  const previousPlain = existingPlainCredential(row);
  const suppliedCredential = Boolean(value.credential);
  const encrypted = suppliedCredential
    ? encryptEmailCredential(value.credential)
    : rowText(row, "encrypted_credential");
  const snapshot = candidateEmailDeliverySnapshot(candidateRow(row, value, encrypted));
  const sourceChanged = suppliedCredential && !rowText(row, "encrypted_credential");
  const credentialChanged = suppliedCredential && previousPlain !== value.credential;
  const storedFingerprint = rowText(row, "candidate_fingerprint");
  const boundFingerprintChanged = (Boolean(storedFingerprint)
    || rowText(row, "verification_status") === "verified")
    && storedFingerprint !== snapshot.fingerprint;
  const resetVerification = configChanged(row, value)
    || credentialChanged || sourceChanged || boundFingerprintChanged;
  await executeAuditedMutation({
    statements: [candidateUpdate(row, value, encrypted, snapshot.fingerprint, resetVerification, current.id)],
    user: current,
    request,
    audit: {
      action: "Saved delivery candidate",
      area: "E-mail Delivery",
      summary: `${actorName(current)} saved a ${value.provider} E-mail delivery candidate; the active provider was not changed.`,
      method: "PUT",
      path,
    },
  });
  return json(await safeView());
};

const snapshotGuard = (row: Row) => ({
  sql: ` WHERE id = 1 AND provider = ? AND smtp_host = ? AND smtp_port = ?
    AND smtp_security = ? AND smtp_username = ? AND encrypted_credential = ?
    AND updated_at = ? AND candidate_fingerprint = ? AND verification_token = ?`,
  args: [rowText(row, "provider"), rowText(row, "smtp_host"), rowPort(row),
    rowText(row, "smtp_security"), rowText(row, "smtp_username"), rowText(row, "encrypted_credential"),
    rowText(row, "updated_at"), rowText(row, "candidate_fingerprint"), rowText(row, "verification_token")],
});

const verificationUpdate = (
  row: Row,
  status: "verified" | "failed",
  error: string,
  fingerprint: string,
  token: string,
  encrypted?: string,
) => {
  const guard = snapshotGuard(row);
  return {
    sql: `UPDATE email_delivery_settings SET verification_status = ?,
      verified_at = CASE WHEN ? = 'verified' THEN CURRENT_TIMESTAMP ELSE verified_at END,
      verification_error = ?, candidate_fingerprint = ?, verification_token = ?,
      encrypted_credential = COALESCE(?, encrypted_credential), updated_at = CURRENT_TIMESTAMP${guard.sql}`,
    args: [status, status, error, fingerprint, token, encrypted ?? null, ...guard.args],
  };
};

const promotionStatement = (
  snapshot: EmailDeliveryCandidateSnapshot,
  encrypted: string,
  userId: number,
): InStatement => ({
  sql: `INSERT INTO email_delivery_active_settings(
    id, provider, smtp_host, smtp_port, smtp_security, smtp_username,
    encrypted_credential, active_fingerprint, candidate_updated_at, activated_by, activated_at
  ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP)
  ON CONFLICT(id) DO UPDATE SET provider = excluded.provider, smtp_host = excluded.smtp_host,
    smtp_port = excluded.smtp_port, smtp_security = excluded.smtp_security,
    smtp_username = excluded.smtp_username, encrypted_credential = excluded.encrypted_credential,
    active_fingerprint = excluded.active_fingerprint, candidate_updated_at = excluded.candidate_updated_at,
    activated_by = excluded.activated_by, activated_at = excluded.activated_at`,
  args: [snapshot.settings.provider, snapshot.settings.host, snapshot.settings.port,
    snapshot.settings.security, snapshot.settings.username, encrypted, snapshot.fingerprint, userId],
});

const senderSyncStatements = (
  snapshot: EmailDeliveryCandidateSnapshot,
  userId: number,
): InStatement[] => {
  if (!snapshot.settings.username.trim()) return [];
  let senderEmail = "";
  try { senderEmail = emailValue(snapshot.settings.username); }
  catch { return []; }
  return [{
    sql: `UPDATE system_email_settings SET sender_email = ?, updated_by = ?,
      updated_at = CURRENT_TIMESTAMP WHERE id = 1`,
    args: [senderEmail, userId],
  }, {
    sql: `UPDATE email_message_templates SET sender_email = ?,
      updated_at = CURRENT_TIMESTAMP`,
    args: [senderEmail],
  }, {
    sql: `UPDATE email_delivery_logs SET sender_email = ?
      WHERE status IN ('queued', 'scheduled', 'failed')`,
    args: [senderEmail],
  }];
};

const auditVerification = async (
  request: Request,
  path: string,
  user: AuthorizedUser,
  provider: EmailDeliveryProvider,
  action: "promoted" | "failed" | "stale",
  statements: InStatement[] = [],
) => executeAuditedMutation({
  statements,
  user,
  request,
  audit: {
    action: action === "promoted" ? "Verified and activated delivery provider"
      : action === "failed" ? "Failed delivery verification" : "Discarded stale delivery verification",
    area: "E-mail Delivery",
    summary: action === "promoted"
      ? `${actorName(user)} verified and activated the ${provider} E-mail delivery candidate.`
      : `${actorName(user)} ${action === "failed" ? "attempted to verify" : "discarded a stale verification result for"} the ${provider} E-mail delivery candidate; the active provider was not changed.`,
    method: "POST",
    path,
  },
});

const persistVerification = async (
  request: Request,
  path: string,
  user: AuthorizedUser,
  row: Row,
  snapshot: EmailDeliveryCandidateSnapshot | undefined,
  error: string,
) => withDatabaseTransaction(async () => {
  const provider = (rowText(row, "provider") || "resend") as EmailDeliveryProvider;
  if (!snapshot || error) {
    const fingerprint = snapshot?.fingerprint ?? rowText(row, "candidate_fingerprint");
    const statement = verificationUpdate(row, "failed", error, fingerprint, "");
    const result = await execute(statement.sql, statement.args);
    await auditVerification(request, path, user, provider, result.rowsAffected === 1 ? "failed" : "stale");
    return false;
  }
  const encrypted = encryptEmailCredential(snapshot.settings.credential);
  const promotedSnapshot = candidateEmailDeliverySnapshot({ ...row, encrypted_credential: encrypted } as Row);
  const statement = verificationUpdate(
    row, "verified", "", promotedSnapshot.fingerprint, randomUUID(), encrypted,
  );
  const result = await execute(statement.sql, statement.args);
  if (result.rowsAffected !== 1) {
    await auditVerification(request, path, user, provider, "stale");
    return false;
  }
  const promotionStatements = [
    promotionStatement(promotedSnapshot, encrypted, user.id),
    ...senderSyncStatements(promotedSnapshot, user.id),
  ];
  await auditVerification(request, path, user, provider, "promoted", promotionStatements);
  return true;
});

const verifySettings = async (request: Request, path: string) => {
  const current = await authorizePermission(request, "notifications.sender.configure");
  const row = await emailDeliverySettingsRow();
  if (!row) throw new ApiError(503, "E-mail delivery configuration is unavailable");
  const provider = (rowText(row, "provider") || "resend") as EmailDeliveryProvider;
  let snapshot: EmailDeliveryCandidateSnapshot | undefined;
  let error = "";
  try {
    snapshot = candidateEmailDeliverySnapshot(row);
    await verifyConfiguredEmailProvider(snapshot.settings);
  } catch (reason) {
    error = safeProviderVerificationError(reason, provider);
  }
  const promoted = await persistVerification(request, path, current, row, snapshot, error);
  return json({
    ...await safeView(),
    ...(!promoted && !error ? { detail: "The candidate changed during verification and was not activated. Retry verification for the current saved candidate." } : {}),
  });
};

export const handleAdminEmailDeliveryRoutes = async (request: Request, path: string) => {
  if (request.method === "GET" && path === "admin/email-delivery-settings") {
    await authorizePermission(request, "notifications.sender.configure");
    return json(await safeView());
  }
  if (request.method === "PUT" && path === "admin/email-delivery-settings") return saveSettings(request, path);
  if (request.method === "POST" && path === "admin/email-delivery-settings/verify") return verifySettings(request, path);
  return undefined;
};
