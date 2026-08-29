"use client";

import { CheckCircle2, CircleAlert, Eye, EyeOff, KeyRound, LockKeyhole, PlugZap } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import {
  getAdminEmailDeliverySettings,
  saveAdminEmailDeliverySettings,
  verifyAdminEmailDeliverySettings,
} from "../api";
import {
  deliveryDraftFrom,
  emailDeliveryProviderOrder,
  emailDeliveryProviderPresets,
  emptyEmailDeliverySetting,
  type EmailDeliveryProvider,
} from "../emailDelivery";
import { AdminRequiredLabel } from "./AdminRequiredMark";

type Props = { token: string; onActivated?: () => void | Promise<void> };
type Feedback = { kind: "success" | "error"; text: string } | null;

const statusLabels = {
  not_configured: "Not configured",
  configured: "Candidate saved — verification required",
  verified: "Verified",
  failed: "Verification failed",
} as const;

const formatVerifiedAt = (value: string | null) => {
  if (!value) return "Not verified yet";
  const timestamp = new Date(value);
  return Number.isNaN(timestamp.valueOf()) ? value : timestamp.toLocaleString();
};

export const EmailDeliveryPanel = ({ onActivated, token }: Props) => {
  const [setting, setSetting] = useState(emptyEmailDeliverySetting);
  const [draft, setDraft] = useState(() => deliveryDraftFrom(emptyEmailDeliverySetting));
  const [isLoading, setIsLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<"save" | "verify" | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [credentialVisible, setCredentialVisible] = useState(false);

  useEffect(() => {
    let active = true;
    void getAdminEmailDeliverySettings(token)
      .then((loaded) => {
        if (!active) return;
        setSetting(loaded);
        setDraft(deliveryDraftFrom(loaded));
      })
      .catch((reason) => {
        if (active) setFeedback({ kind: "error", text: reason instanceof Error ? reason.message : "Delivery configuration could not be loaded." });
      })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [token]);

  const selectProvider = (provider: EmailDeliveryProvider) => {
    setCredentialVisible(false);
    setDraft((current) => {
      if (current.provider === provider) return current;
      const preset = emailDeliveryProviderPresets[provider];
      return {
        provider,
        smtp_host: preset.smtpHost,
        smtp_port: preset.smtpPort,
        security: preset.security,
        username: "",
        credential: "",
      };
    });
    setFeedback(null);
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusyAction("save");
    setFeedback(null);
    try {
      const updated = await saveAdminEmailDeliverySettings(draft, token);
      setSetting(updated);
      setDraft(deliveryDraftFrom(updated));
      setCredentialVisible(false);
      const activeProvider = updated.active_provider
        ? emailDeliveryProviderPresets[updated.active_provider].label
        : null;
      setFeedback({
        kind: "success",
        text: activeProvider
          ? `Candidate configuration saved. ${activeProvider} remains the active production provider until this candidate passes verification.`
          : "Candidate configuration saved. No production provider is active until this candidate passes verification.",
      });
    } catch (reason) {
      setFeedback({ kind: "error", text: reason instanceof Error ? reason.message : "Delivery configuration could not be saved." });
    } finally {
      setBusyAction(null);
    }
  };

  const verify = async () => {
    setBusyAction("verify");
    setFeedback(null);
    try {
      const updated = await verifyAdminEmailDeliverySettings(token);
      setSetting(updated);
      setFeedback(updated.detail
        ? { kind: "error", text: updated.detail }
        : updated.status === "verified"
          ? { kind: "success", text: `Delivery connection verified. ${emailDeliveryProviderPresets[updated.active_provider ?? updated.provider].label} is now the active production provider.` }
          : { kind: "error", text: updated.last_error || "The delivery connection could not be verified." });
      if (updated.status === "verified") await onActivated?.();
    } catch (reason) {
      setFeedback({ kind: "error", text: reason instanceof Error ? reason.message : "The delivery connection could not be verified." });
    } finally {
      setBusyAction(null);
    }
  };

  if (isLoading) return <div className="adminNotice" role="status">Loading delivery configuration…</div>;

  const preset = emailDeliveryProviderPresets[draft.provider];
  const isCustomSmtp = draft.provider === "custom_smtp";
  const hasSavedCredential = setting.credential_configured && setting.provider === draft.provider;
  const hasUnsavedChanges = draft.provider !== setting.provider
    || draft.smtp_host !== setting.smtp_host
    || draft.smtp_port !== setting.smtp_port
    || draft.security !== setting.security
    || draft.username !== setting.username
    || Boolean(draft.credential);
  const statusClass = setting.status === "verified" ? "verified" : setting.status === "failed" ? "failed" : "pending";
  const activeProviderLabel = setting.has_active_configuration && setting.active_provider
    ? emailDeliveryProviderPresets[setting.active_provider].label
    : "None";

  return <form className="adminSettingsForm emailDeliveryForm" onSubmit={save}>
    <div className="adminEditorTitle emailDeliveryHeading"><div><h2>Delivery Provider</h2><p>Configure the service that delivers all workflow, password-security, and protected Audit E-mails.</p></div></div>

    <div className="emailDeliveryProviderGrid" role="group" aria-label="E-mail delivery provider">
      {emailDeliveryProviderOrder.map((provider) => {
        const option = emailDeliveryProviderPresets[provider];
        return <button aria-pressed={draft.provider === provider} className={draft.provider === provider ? "selected" : ""} key={provider} onClick={() => selectProvider(provider)} type="button"><strong>{option.label}</strong><small>{option.description}</small></button>;
      })}
    </div>

    <div className="emailDeliveryGuidance"><KeyRound /><p><strong>{preset.credentialLabel}</strong><span>{preset.guidance}</span></p></div>

    {preset.usesSmtp ? <div className="emailDeliveryFieldGrid">
      <label><AdminRequiredLabel>SMTP host</AdminRequiredLabel><input readOnly={!isCustomSmtp} required value={draft.smtp_host} onChange={(event) => setDraft({ ...draft, smtp_host: event.target.value })} /><small>{isCustomSmtp ? "Use the exact server name supplied by the provider." : "Provider preset; choose Custom SMTP to edit."}</small></label>
      <label><AdminRequiredLabel>SMTP port</AdminRequiredLabel><input min={1} max={65535} readOnly={!isCustomSmtp} required type="number" value={draft.smtp_port} onChange={(event) => setDraft({ ...draft, smtp_port: Number(event.target.value) })} /></label>
      <label><AdminRequiredLabel>Connection security</AdminRequiredLabel><select disabled={!isCustomSmtp} value={draft.security} onChange={(event) => setDraft({ ...draft, security: event.target.value as "starttls" | "tls" })}><option value="starttls">STARTTLS</option><option value="tls">TLS</option></select></label>
      <label className="emailDeliveryUsername"><AdminRequiredLabel>Full mailbox / SMTP username</AdminRequiredLabel><input autoComplete="username" required value={draft.username} onChange={(event) => setDraft({ ...draft, username: event.target.value })} /><small>Enter the complete mailbox address or provider-issued SMTP username.</small></label>
    </div> : null}

    <label className="emailDeliveryCredential"><AdminRequiredLabel>{preset.credentialLabel}</AdminRequiredLabel><span className="emailDeliveryCredentialControl"><input autoComplete="new-password" name="email_delivery_credential" placeholder={hasSavedCredential ? "Leave blank to keep the saved credential" : "Enter credential"} required={!hasSavedCredential} type={credentialVisible ? "text" : "password"} value={draft.credential} onChange={(event) => setDraft({ ...draft, credential: event.target.value })} /><button aria-label={credentialVisible ? "Hide provider credential" : "Show provider credential"} aria-pressed={credentialVisible} onClick={(event) => { event.preventDefault(); setCredentialVisible((visible) => !visible); }} title={credentialVisible ? "Hide credential" : "Show credential"} type="button">{credentialVisible ? <EyeOff /> : <Eye />}</button></span><small>Blank preserves the saved secret. Credential contents are never displayed after saving.</small></label>
    <div className={`emailDeliveryCredentialState ${hasSavedCredential ? "saved" : "missing"}`}>{hasSavedCredential ? <><LockKeyhole /><span>•••••••• · Credential saved</span></> : <><CircleAlert /><span>No credential saved for this provider</span></>}</div>

    <section className={`emailDeliveryStatus ${statusClass}`} aria-label="Delivery connection status">
      <div>{setting.status === "verified" ? <CheckCircle2 /> : <CircleAlert />}<span><small>CANDIDATE STATUS</small><strong>{statusLabels[setting.status]}</strong></span></div>
      <dl><div><dt>Active provider</dt><dd>{activeProviderLabel}</dd></div><div><dt>Saved candidate</dt><dd>{emailDeliveryProviderPresets[setting.provider].label}</dd></div><div><dt>Last verified</dt><dd>{formatVerifiedAt(setting.last_verified_at)}</dd></div></dl>
      {setting.last_error ? <p role="alert">{setting.last_error}</p> : null}
    </section>

    <div className="emailDeliveryActions">
      <button className="adminActionButton" disabled={busyAction !== null} type="submit">{busyAction === "save" ? "Saving…" : "Save Configuration"}</button>
      <button className="adminActionButton secondary" disabled={busyAction !== null || !setting.credential_configured || hasUnsavedChanges} onClick={() => void verify()} type="button"><PlugZap />{busyAction === "verify" ? "Verifying…" : "Verify Connection"}</button>
      <small>{hasUnsavedChanges ? <strong>Save changes before verification. </strong> : null}Saving creates a candidate; an existing Active provider continues until verification promotes the candidate. Connection verification checks provider authentication only and does not prove From-address authorization. Use a Messages test to confirm provider acceptance. Inbox placement, spam filtering, and final delivery can only be confirmed through provider events or recipient receipt.</small>
    </div>
    {feedback ? <p className={feedback.kind === "success" ? "adminSuccess" : "adminError"} role={feedback.kind === "success" ? "status" : "alert"}>{feedback.text}</p> : null}
  </form>;
};
