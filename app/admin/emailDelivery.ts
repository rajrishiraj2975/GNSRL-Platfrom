export type EmailDeliveryProvider = "resend" | "gmail" | "google_workspace" | "microsoft365" | "outlook" | "custom_smtp";
export type EmailDeliverySecurity = "starttls" | "tls";
export type EmailDeliveryStatus = "not_configured" | "configured" | "verified" | "failed";

export type EmailDeliverySetting = {
  provider: EmailDeliveryProvider;
  smtp_host: string;
  smtp_port: number;
  security: EmailDeliverySecurity;
  username: string;
  credential_configured: boolean;
  status: EmailDeliveryStatus;
  last_verified_at: string | null;
  last_error: string;
  detail?: string;
  has_active_configuration: boolean;
  active_provider: EmailDeliveryProvider | null;
};

export type EmailDeliveryDraft = Pick<EmailDeliverySetting,
  "provider" | "smtp_host" | "smtp_port" | "security" | "username"
> & { credential: string };

export type EmailDeliveryProviderPreset = {
  label: string;
  description: string;
  credentialLabel: string;
  guidance: string;
  smtpHost: string;
  smtpPort: number;
  security: EmailDeliverySecurity;
  usesSmtp: boolean;
};

export const emailDeliveryProviderOrder: EmailDeliveryProvider[] = [
  "resend", "gmail", "google_workspace", "microsoft365", "outlook", "custom_smtp",
];

export const emailDeliveryProviderPresets: Record<EmailDeliveryProvider, EmailDeliveryProviderPreset> = {
  resend: {
    label: "Resend",
    description: "API delivery for a verified sending domain.",
    credentialLabel: "Resend API key",
    guidance: "Create an API key in Resend and verify the System Sender domain before production delivery.",
    smtpHost: "",
    smtpPort: 443,
    security: "tls",
    usesSmtp: false,
  },
  gmail: {
    label: "Gmail",
    description: "Personal Gmail mailbox using SMTP.",
    credentialLabel: "Google App Password",
    guidance: "Use the full Gmail address. Google normally requires 2-Step Verification and an App Password; SMTP access must be allowed for the account.",
    smtpHost: "smtp.gmail.com",
    smtpPort: 587,
    security: "starttls",
    usesSmtp: true,
  },
  google_workspace: {
    label: "Google Workspace",
    description: "GNSRL or another custom domain hosted on Google.",
    credentialLabel: "Google App Password",
    guidance: "Use the full hosted mailbox address. The Workspace administrator must allow SMTP access; 2-Step Verification and an App Password are normally required.",
    smtpHost: "smtp.gmail.com",
    smtpPort: 587,
    security: "starttls",
    usesSmtp: true,
  },
  microsoft365: {
    label: "Microsoft 365",
    description: "GNSRL or another custom domain hosted on Microsoft.",
    credentialLabel: "Microsoft SMTP credential",
    guidance: "Use the full hosted mailbox address. SMTP AUTH must be enabled for the tenant and mailbox. Basic SMTP authentication is scheduled to be disabled by default after December 2026; for durable production delivery, prefer Resend with a verified GNSRL-owned domain or Microsoft OAuth.",
    smtpHost: "smtp.office365.com",
    smtpPort: 587,
    security: "starttls",
    usesSmtp: true,
  },
  outlook: {
    label: "Outlook / Hotmail",
    description: "Consumer Microsoft mailbox using SMTP.",
    credentialLabel: "Mailbox credential or App Password",
    guidance: "Use the full Outlook or Hotmail address. The account must allow SMTP authentication and may require an App Password.",
    smtpHost: "smtp-mail.outlook.com",
    smtpPort: 587,
    security: "starttls",
    usesSmtp: true,
  },
  custom_smtp: {
    label: "Custom SMTP",
    description: "Any provider that supplies standard SMTP settings.",
    credentialLabel: "SMTP credential",
    guidance: "Enter the host, port, encryption mode, username, and credential supplied by the mail provider. Confirm that SMTP authentication is enabled.",
    smtpHost: "",
    smtpPort: 587,
    security: "starttls",
    usesSmtp: true,
  },
};

export const emptyEmailDeliverySetting: EmailDeliverySetting = {
  provider: "resend",
  smtp_host: "",
  smtp_port: 443,
  security: "tls",
  username: "",
  credential_configured: false,
  status: "not_configured",
  last_verified_at: null,
  last_error: "",
  has_active_configuration: false,
  active_provider: null,
};

export const deliveryDraftFrom = (setting: EmailDeliverySetting): EmailDeliveryDraft => ({
  provider: setting.provider,
  smtp_host: setting.smtp_host,
  smtp_port: setting.smtp_port,
  security: setting.security,
  username: setting.username,
  credential: "",
});
