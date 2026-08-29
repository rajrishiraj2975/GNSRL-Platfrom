import { isIP } from "node:net";
import type { Row } from "@libsql/client/web";
import { firstRow } from "./database";
import { ApiError, emailValue, integerValue, requiredString } from "./http";
import {
  decryptEmailCredential,
  emailCredentialFingerprint,
} from "./emailCredentialCrypto";

export { decryptEmailCredential, encryptEmailCredential } from "./emailCredentialCrypto";

export const emailDeliveryProviders = [
  "resend",
  "gmail",
  "google_workspace",
  "microsoft365",
  "outlook",
  "custom_smtp",
] as const;
export type EmailDeliveryProvider = typeof emailDeliveryProviders[number];
export type EmailTransportSecurity = "tls" | "starttls";

type DeliveryPreset = {
  host: string;
  port: number;
  security: EmailTransportSecurity;
};

export const emailDeliveryPresets: Readonly<Partial<Record<EmailDeliveryProvider, DeliveryPreset>>> = Object.freeze({
  gmail: { host: "smtp.gmail.com", port: 587, security: "starttls" },
  google_workspace: { host: "smtp.gmail.com", port: 587, security: "starttls" },
  microsoft365: { host: "smtp.office365.com", port: 587, security: "starttls" },
  outlook: { host: "smtp-mail.outlook.com", port: 587, security: "starttls" },
});

export const emailDeliverySettingsRow = async () => firstRow(
  "SELECT * FROM email_delivery_settings WHERE id = 1",
);

export const activeEmailDeliverySettingsRow = async () => firstRow(
  "SELECT * FROM email_delivery_active_settings WHERE id = 1",
);

const providerValue = (value: unknown): EmailDeliveryProvider => {
  const provider = requiredString(value, "Delivery provider", 3, 40) as EmailDeliveryProvider;
  if (!emailDeliveryProviders.includes(provider)) throw new ApiError(422, "Select a supported E-mail delivery provider");
  return provider;
};

const publicSmtpHostname = (value: unknown) => {
  const host = requiredString(value, "SMTP host", 4, 253).toLowerCase();
  if (
    isIP(host)
    || !host.includes(".")
    || /[:/\\\s]/.test(host)
    || /\.(?:local|localhost|internal|invalid|test|example|onion)$/.test(host)
    || host === "localhost"
    || !host.split(".").every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  ) throw new ApiError(422, "Custom SMTP host must be a public DNS hostname");
  return host;
};

const securityValue = (value: unknown): EmailTransportSecurity => {
  if (value !== "tls" && value !== "starttls") {
    throw new ApiError(422, "SMTP security must be TLS or STARTTLS; unencrypted delivery is not supported");
  }
  return value;
};

const credentialValue = (value: unknown, provider: EmailDeliveryProvider) => {
  if (value === undefined || value === null || value === "") return "";
  const credential = requiredString(value, "Provider credential", 1, 2_000);
  if (provider === "resend" && !/^re_[a-zA-Z0-9_-]{5,}$/.test(credential)) {
    throw new ApiError(422, "Enter a valid Resend API key");
  }
  return credential;
};

export const normalizeEmailDeliverySettings = (body: Record<string, unknown>) => {
  const provider = providerValue(body.provider);
  const preset = emailDeliveryPresets[provider];
  const host = preset?.host ?? (provider === "resend" ? "" : publicSmtpHostname(body.smtp_host));
  const port = preset?.port ?? (provider === "resend" ? 443 : integerValue(body.smtp_port, "SMTP port", 1, 65_535));
  const security = preset?.security ?? (provider === "resend" ? "tls" : securityValue(body.security));
  const username = provider === "resend"
    ? ""
    : provider === "custom_smtp"
      ? requiredString(body.username, "SMTP username", 1, 320)
      : emailValue(body.username);
  return { provider, host, port, security, username, credential: credentialValue(body.credential, provider) };
};

const rowString = (row: Row | undefined, key: string) => String(row?.[key] ?? "");
const rowNumber = (row: Row | undefined, key: string) => Number(row?.[key] ?? 0);
const environmentResendCredential = () => process.env.RESEND_API_KEY?.trim() ?? "";

export type ConfiguredEmailDelivery = {
  provider: EmailDeliveryProvider;
  host: string;
  port: number;
  security: EmailTransportSecurity;
  username: string;
  credential: string;
};

export type EmailDeliveryCredentialSource = "stored" | "resend_env" | "none";
export type EmailDeliveryCandidateSnapshot = {
  settings: ConfiguredEmailDelivery;
  credentialSource: EmailDeliveryCredentialSource;
  fingerprint: string;
};

const settingsFromRow = (row: Row, credential: string): ConfiguredEmailDelivery => ({
  provider: (rowString(row, "provider") || "resend") as EmailDeliveryProvider,
  host: rowString(row, "smtp_host"),
  port: rowNumber(row, "smtp_port") || 587,
  security: (rowString(row, "smtp_security") || "starttls") as EmailTransportSecurity,
  username: rowString(row, "smtp_username"),
  credential,
});

const snapshotFingerprint = (settings: ConfiguredEmailDelivery, credentialSource: EmailDeliveryCredentialSource) => (
  `v1.${emailCredentialFingerprint(JSON.stringify({ ...settings, credentialSource }))}`
);

export const candidateEmailDeliverySnapshot = (row: Row): EmailDeliveryCandidateSnapshot => {
  const encrypted = rowString(row, "encrypted_credential");
  const provider = (rowString(row, "provider") || "resend") as EmailDeliveryProvider;
  const credentialSource: EmailDeliveryCredentialSource = encrypted
    ? "stored"
    : provider === "resend" && environmentResendCredential()
      ? "resend_env"
      : "none";
  const credential = encrypted
    ? decryptEmailCredential(encrypted)
    : credentialSource === "resend_env"
      ? environmentResendCredential()
      : "";
  const settings = settingsFromRow(row, credential);
  return { settings, credentialSource, fingerprint: snapshotFingerprint(settings, credentialSource) };
};

const candidateViewState = (row: Row | undefined) => {
  if (!row) return { status: "not_configured" as const, error: "" };
  const encrypted = rowString(row, "encrypted_credential");
  const provider = rowString(row, "provider") || "resend";
  if (!encrypted && (provider !== "resend" || !environmentResendCredential())) {
    return { status: "not_configured" as const, error: "" };
  }
  try {
    const snapshot = candidateEmailDeliverySnapshot(row);
    const storedFingerprint = rowString(row, "candidate_fingerprint");
    const verification = rowString(row, "verification_status");
    if (storedFingerprint && storedFingerprint !== snapshot.fingerprint) {
      return { status: "configured" as const, error: "" };
    }
    if (verification === "failed") {
      return { status: "failed" as const, error: rowString(row, "verification_error") };
    }
    if (verification === "verified" && storedFingerprint) {
      return { status: "verified" as const, error: "" };
    }
    return { status: "configured" as const, error: "" };
  } catch {
    return { status: "failed" as const, error: "The saved E-mail credential cannot be decrypted" };
  }
};

export const emailDeliverySettingsView = (row: Row | undefined, activeRow?: Row) => {
  const state = candidateViewState(row);
  const environmentFallbackActive = !activeRow && Boolean(environmentResendCredential());
  return {
    provider: (rowString(row, "provider") || "resend") as EmailDeliveryProvider,
    smtp_host: rowString(row, "smtp_host"),
    smtp_port: rowNumber(row, "smtp_port") || 587,
    security: (rowString(row, "smtp_security") || "starttls") as EmailTransportSecurity,
    username: rowString(row, "smtp_username"),
    credential_configured: state.status !== "not_configured",
    status: state.status,
    last_verified_at: rowString(row, "verified_at") || null,
    last_error: state.error,
    has_active_configuration: Boolean(activeRow) || environmentFallbackActive,
    active_provider: activeRow
      ? (rowString(activeRow, "provider") as EmailDeliveryProvider)
      : environmentFallbackActive ? "resend" as const : null,
  };
};

export const configuredEmailDelivery = async (): Promise<ConfiguredEmailDelivery> => {
  const active = await activeEmailDeliverySettingsRow();
  if (active) return settingsFromRow(active, decryptEmailCredential(rowString(active, "encrypted_credential")));
  return {
    provider: "resend",
    host: "",
    port: 443,
    security: "tls",
    username: "",
    credential: environmentResendCredential(),
  };
};
