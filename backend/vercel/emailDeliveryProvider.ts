import { createHash } from "node:crypto";
import nodemailer from "nodemailer";
import { ApiError } from "./http";
import {
  configuredEmailDelivery,
  type ConfiguredEmailDelivery,
  type EmailDeliveryProvider,
} from "./emailDeliverySettings";
import { resolvePublicSmtpAddress } from "./smtpNetworkSafety";

export type ProviderEmailAttachment = {
  filename: string;
  content: string;
  contentType?: string;
};

export type ProviderEmailMessage = {
  sender: string;
  recipient: string;
  subject: string;
  content: string;
  idempotencyKey: string;
  replyTo?: string;
  attachments?: ProviderEmailAttachment[];
};

export type ProviderAcceptance = {
  provider: EmailDeliveryProvider;
  messageId: string;
};

const deliveryNotConfigured = () => new ApiError(503, "E-mail provider or credential is not configured");
const safeSmtpCodes = new Set([
  "EAUTH", "ECONNECTION", "ECONNREFUSED", "EENVELOPE", "EHOSTUNREACH",
  "EMESSAGE", "ENOTFOUND", "ESOCKET", "ETIMEDOUT", "ETLS",
]);

const safeSmtpCode = (error: unknown) => {
  const code = typeof error === "object" && error && "code" in error
    ? String((error as { code?: unknown }).code ?? "").toUpperCase()
    : "";
  return safeSmtpCodes.has(code) ? ` (${code})` : "";
};

const smtpFailure = (error: unknown, operation: "send" | "verify") => new ApiError(
  502,
  `${operation === "send" ? "SMTP provider did not accept the E-mail" : "SMTP connection or authentication failed"}${safeSmtpCode(error)}`,
);

const requireConfigured = (settings: ConfiguredEmailDelivery) => {
  if (!settings.credential) throw deliveryNotConfigured();
  if (settings.provider !== "resend") {
    if (!settings.host || !settings.username || !["tls", "starttls"].includes(settings.security)) {
      throw deliveryNotConfigured();
    }
  }
  return settings;
};

const smtpTransport = async (settings: ConfiguredEmailDelivery) => {
  const connectionHost = settings.provider === "custom_smtp"
    ? await resolvePublicSmtpAddress(settings.host)
    : settings.host;
  return nodemailer.createTransport({
    host: connectionHost,
    port: settings.port,
    secure: settings.security === "tls",
    requireTLS: settings.security === "starttls",
    auth: { user: settings.username, pass: settings.credential },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    tls: {
      minVersion: "TLSv1.2",
      rejectUnauthorized: true,
      servername: settings.host,
    },
  });
};

const resendSend = async (credential: string, message: ProviderEmailMessage) => {
  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${credential}`,
        "Content-Type": "application/json",
        "Idempotency-Key": message.idempotencyKey,
      },
      body: JSON.stringify({
        from: message.sender,
        to: [message.recipient],
        subject: message.subject,
        text: message.content,
        attachments: message.attachments ?? [],
        ...(message.replyTo?.trim() ? { reply_to: message.replyTo.trim() } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ApiError(502, "Resend delivery provider could not be reached");
  }
  if (!response.ok) throw new ApiError(502, `E-mail provider returned ${response.status}`);
  const responseBody = await response.json().catch(() => undefined) as { id?: unknown } | undefined;
  const messageId = typeof responseBody?.id === "string" && /^[a-zA-Z0-9_-]{1,200}$/.test(responseBody.id)
    ? responseBody.id
    : "";
  return { provider: "resend", messageId } satisfies ProviderAcceptance;
};

const smtpSend = async (settings: ConfiguredEmailDelivery, message: ProviderEmailMessage) => {
  let transport: ReturnType<typeof nodemailer.createTransport> | undefined;
  try {
    transport = await smtpTransport(settings);
    const digest = createHash("sha256").update(message.idempotencyKey).digest("hex");
    const messageId = `<gnsrl-${digest}@idempotency.gnsrl.org>`;
    const result = await transport.sendMail({
      from: message.sender,
      to: message.recipient,
      subject: message.subject,
      text: message.content,
      replyTo: message.replyTo?.trim() || undefined,
      messageId,
      attachments: (message.attachments ?? []).map((attachment) => ({
        filename: attachment.filename,
        content: Buffer.from(attachment.content, "base64"),
        contentType: attachment.contentType,
      })),
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    if (!result.accepted?.length) throw new ApiError(502, "SMTP provider did not accept the E-mail");
    return { provider: settings.provider, messageId } satisfies ProviderAcceptance;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw smtpFailure(error, "send");
  } finally {
    try { transport?.close(); } catch { /* Never surface raw SMTP close errors. */ }
  }
};

export const sendProviderEmail = async (message: ProviderEmailMessage) => {
  if (!message.sender.trim()) throw deliveryNotConfigured();
  const settings = requireConfigured(await configuredEmailDelivery());
  if (settings.provider === "resend") return resendSend(settings.credential, message);
  return smtpSend(settings, message);
};

const smtpVerify = async (settings: ConfiguredEmailDelivery) => {
  let transport: ReturnType<typeof nodemailer.createTransport> | undefined;
  try {
    transport = await smtpTransport(settings);
    if (!await transport.verify()) throw new ApiError(502, "SMTP provider verification was not accepted");
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw smtpFailure(error, "verify");
  } finally {
    try { transport?.close(); } catch { /* Never surface raw SMTP close errors. */ }
  }
};

export const verifyConfiguredEmailProvider = async (candidate?: ConfiguredEmailDelivery) => {
  const settings = requireConfigured(candidate ?? await configuredEmailDelivery());
  if (settings.provider === "resend") {
    await smtpVerify({
      ...settings,
      host: "smtp.resend.com",
      port: 465,
      security: "tls",
      username: "resend",
    });
  } else await smtpVerify(settings);
  return settings.provider;
};

export const safeProviderVerificationError = (error: unknown, provider: EmailDeliveryProvider) => {
  if (error instanceof ApiError) return error.message;
  return provider === "resend"
    ? "Resend could not be reached to validate the saved credential"
    : `SMTP connection or authentication failed${safeSmtpCode(error)}`;
};
