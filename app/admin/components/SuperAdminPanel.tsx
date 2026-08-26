"use client";

import { Eye, EyeOff, KeyRound, RefreshCw, ShieldCheck, UserMinus, UserPlus } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { createAdminResource, getAdminResource, updateAdminResource } from "../api";
import { AdminRequiredLabel } from "./AdminRequiredMark";

type SaSlot = "primary" | "secondary";

type SlotUser = {
  sa_slot: SaSlot;
  user_id: number;
  full_name: string;
  primary_email: string;
  secondary_email: string;
  primary_email_verified: boolean;
  force_password_change: boolean;
  is_active: boolean;
};

type Candidate = {
  user_id: number;
  full_name: string;
  primary_email: string;
  membership_id: string;
  membership_end_date: string;
  onboarding_status: "established" | "invitation_required";
};

type SuperAdminView = {
  max_super_admins: 2;
  current_user_sa_slot: SaSlot;
  can_manage_secondary: boolean;
  slots: { primary: SlotUser; secondary: SlotUser | null };
  eligible_candidates: Candidate[];
  appointment?: { invitation_required: boolean; setup_url?: string };
};

type Props = {
  token: string;
  onSessionEnded?: () => void;
  passwordRevealSeconds?: number;
};

type PasswordEntryProps = {
  autoComplete: "current-password" | "new-password";
  isVisible: boolean;
  label: string;
  minLength?: number;
  name: string;
  onToggle: () => void;
  passwordRevealSeconds: number;
};

const PasswordEntry = ({ autoComplete, isVisible, label, minLength, name, onToggle, passwordRevealSeconds }: PasswordEntryProps) => <label>
  <AdminRequiredLabel>{label}</AdminRequiredLabel>
  <span className="saPasswordField">
    <input autoComplete={autoComplete} minLength={minLength} name={name} type={isVisible ? "text" : "password"} required />
    <button
      aria-label={`${isVisible ? "Hide" : "Show"} ${label.toLowerCase()}`}
      onClick={onToggle}
      title={isVisible ? "Hide password" : `Show password for ${passwordRevealSeconds} seconds`}
      type="button"
    >{isVisible ? <EyeOff /> : <Eye />}</button>
  </span>
</label>;

const passwordPolicyError = (password: string) => {
  const digits = password.match(/[0-9]/g)?.length ?? 0;
  return password.length >= 8 && /[A-Z]/.test(password) && /[^\p{L}\p{N}\s]/u.test(password) && digits >= 4
    ? ""
    : "Use at least 8 characters, including 1 uppercase letter, 1 special character, and 4 digits.";
};

export const SuperAdminPanel = ({ token, onSessionEnded, passwordRevealSeconds = 2 }: Props) => {
  const [data, setData] = useState<SuperAdminView | null>(null);
  const [candidateId, setCandidateId] = useState(0);
  const [selectedCommunicationEmail, setSelectedCommunicationEmail] = useState("");
  const [visiblePassword, setVisiblePassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const passwordTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const loaded = await getAdminResource<SuperAdminView>("/admin/super-admins", token);
      setData(loaded);
      setSelectedCommunicationEmail(loaded.slots[loaded.current_user_sa_slot]?.primary_email ?? "");
      setCandidateId((current) => loaded.eligible_candidates.some((candidate) => candidate.user_id === current)
        ? current
        : loaded.eligible_candidates[0]?.user_id ?? 0);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Super Admin access could not be loaded");
    }
  }, [token]);

  useEffect(() => {
    let active = true;
    void getAdminResource<SuperAdminView>("/admin/super-admins", token)
      .then((loaded) => {
        if (!active) return;
        setData(loaded);
        setSelectedCommunicationEmail(loaded.slots[loaded.current_user_sa_slot]?.primary_email ?? "");
        setCandidateId(loaded.eligible_candidates[0]?.user_id ?? 0);
      })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Super Admin access could not be loaded"); });
    return () => { active = false; };
  }, [token]);

  useEffect(() => () => {
    if (passwordTimer.current) clearTimeout(passwordTimer.current);
  }, []);

  const togglePassword = (field: string) => {
    if (passwordTimer.current) clearTimeout(passwordTimer.current);
    if (visiblePassword === field) {
      setVisiblePassword("");
      return;
    }
    setVisiblePassword(field);
    passwordTimer.current = setTimeout(() => setVisiblePassword(""), Math.max(1, passwordRevealSeconds) * 1000);
  };

  const appoint = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!data || !candidateId) return;
    const values = new FormData(event.currentTarget);
    const replacing = Boolean(data.slots.secondary);
    if (replacing && !window.confirm(`Replace ${data.slots.secondary?.full_name} as Second Super Admin? Their Super Admin sessions will end, but ordinary roles will remain.`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const loaded = await createAdminResource<object, SuperAdminView>("/admin/super-admins/secondary", token, {
        candidate_user_id: candidateId,
        current_password: values.get("current_password"),
        replace_existing: replacing,
      });
      setData(loaded); event.currentTarget.reset();
      setMessage(loaded.appointment?.invitation_required
        ? "Second Super Admin position reserved. The mandatory password-setup invitation has been queued."
        : replacing ? "Second Super Admin replaced." : "Second Super Admin appointed.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The appointment could not be completed"); }
    finally { setBusy(false); }
  };

  const revoke = async () => {
    if (!data?.slots.secondary) return;
    const currentPassword = window.prompt(`Enter your current password to remove ${data.slots.secondary.full_name} as Second Super Admin.`);
    if (!currentPassword) return;
    if (!window.confirm("Confirm removal. Ordinary roles remain, but Super Admin access and active sessions end.")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const loaded = await createAdminResource<object, SuperAdminView>("/admin/super-admins/secondary/revoke", token, { current_password: currentPassword });
      setData(loaded); setMessage("Second Super Admin access removed.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Second Super Admin access could not be removed"); }
    finally { setBusy(false); }
  };

  const changePrimaryEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const values = new FormData(event.currentTarget);
    const retainPrevious = values.get("retain_previous") === "on";
    const newEmail = String(values.get("new_email") ?? "").trim().toLowerCase();
    const existingSecondary = data?.slots.primary.secondary_email.trim().toLowerCase() ?? "";
    const replacesSecondary = retainPrevious && Boolean(existingSecondary) && existingSecondary !== newEmail;
    if (replacesSecondary && !window.confirm(`Keeping the previous Primary E-mail will replace ${existingSecondary} as Secondary. Continue?`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await updateAdminResource("/admin/super-admins/primary-email", token, {
        new_email: newEmail,
        current_password: values.get("current_password"),
        retain_previous_as_secondary: retainPrevious,
        replace_existing_secondary: replacesSecondary,
      });
      setMessage("Primary E-mail changed. Sign in again using the updated login identity.");
      onSessionEnded?.();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Primary E-mail could not be changed"); }
    finally { setBusy(false); }
  };

  const chooseCommunicationEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!data?.slots.primary.secondary_email || selectedCommunicationEmail === data.slots.primary.primary_email) return;
    const values = new FormData(event.currentTarget);
    setBusy(true); setError(""); setMessage("");
    try {
      await updateAdminResource("/admin/super-admins/primary-email", token, {
        new_email: selectedCommunicationEmail,
        current_password: values.get("current_password"),
        retain_previous_as_secondary: true,
        replace_existing_secondary: false,
      });
      setMessage("Communication E-mail changed. Both addresses still use one SA password. Sign in again.");
      onSessionEnded?.();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Communication E-mail could not be changed"); }
    finally { setBusy(false); }
  };

  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
    const password = String(values.get("new_password") ?? "");
    const confirmation = String(values.get("confirm_password") ?? "");
    const policyError = passwordPolicyError(password);
    if (policyError) { setError(policyError); return; }
    if (password !== confirmation) { setError("Passwords do not match"); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      await updateAdminResource("/admin/super-admins/password", token, {
        current_password: values.get("current_password"), new_password: password, confirm_password: confirmation,
      });
      form.reset(); setMessage("Password changed. All sessions ended; sign in again.");
      onSessionEnded?.();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Password could not be changed"); }
    finally { setBusy(false); }
  };

  const changeSecondaryEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
    setBusy(true); setError(""); setMessage("");
    try {
      await updateAdminResource("/admin/super-admins/secondary-email", token, {
        new_email: values.get("new_email"), current_password: values.get("current_password"),
      });
      form.reset(); setMessage("Secondary login E-mail updated. The Primary E-mail remains the communication destination.");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Secondary E-mail could not be changed"); }
    finally { setBusy(false); }
  };

  if (!data) return <section className="adminPanel"><p className="adminEmpty">Loading Super Admin access…</p>{error ? <p className="adminError">{error}</p> : null}</section>;
  const slots = [data.slots.primary, data.slots.secondary];
  const currentSlot = data.slots[data.current_user_sa_slot];

  return <section className="adminPanel roleAssignmentPanel">
    <div className="adminPanelHeading"><div><span>PROTECTED ACCESS</span><h1>Super Admins</h1></div><p>The system has one permanent Primary position and no more than one Second Super Admin.</p></div>
    {currentSlot?.force_password_change ? <div className="adminError"><strong>Password change required.</strong> Create a compliant private password below before continuing normal Admin work.</div> : null}
    <div className="roleMemberTable adminDataTable">
      <div className="adminDataHeader"><span>Position</span><span>Administrator</span><span>Primary E-mail</span><span>Secondary E-mail</span><span>Status</span><span>Action</span></div>
      {slots.map((slot, index) => slot ? <article key={slot.sa_slot}><strong><ShieldCheck />{slot.sa_slot === "primary" ? "Primary SA" : "Second SA"}</strong><span>{slot.full_name}</span><span>{slot.primary_email}</span><span>{slot.secondary_email || "—"}</span><i>{slot.is_active ? "Active" : "Suspended"}</i><div className="adminRowActions">{slot.sa_slot === "secondary" && data.can_manage_secondary ? <button aria-label={`Remove ${slot.full_name} as Second Super Admin`} disabled={busy} onClick={() => void revoke()} type="button"><UserMinus /></button> : <span>Protected</span>}</div></article> : <article key={index}><strong>Second SA</strong><span>Vacant</span><span>—</span><span>—</span><i>Available</i><div /></article>)}
    </div>
    <div className="accountProfileGrid">
      {data.can_manage_secondary ? <form className="adminSettingsForm" onSubmit={appoint}>
        <h2><UserPlus />{data.slots.secondary ? "Replace Second SA" : "Appoint Second SA"}</h2>
        <label><AdminRequiredLabel>Eligible member</AdminRequiredLabel><select disabled={!data.eligible_candidates.length || busy} onChange={(event) => setCandidateId(Number(event.target.value))} value={candidateId}>{data.eligible_candidates.map((candidate) => <option key={candidate.user_id} value={candidate.user_id}>{candidate.full_name} · {candidate.membership_id}{candidate.onboarding_status === "invitation_required" ? " · Setup required" : ""}</option>)}</select></label>
        <PasswordEntry autoComplete="current-password" isVisible={visiblePassword === "appoint-current"} label="Current password" name="current_password" onToggle={() => togglePassword("appoint-current")} passwordRevealSeconds={passwordRevealSeconds} />
        <small>{data.eligible_candidates.length ? "The candidate must remain an approved, active member with a verified Primary E-mail." : "No eligible Admin member is available."}</small>
        <button disabled={busy || !candidateId} type="submit">{data.slots.secondary ? "Replace Second SA" : "Appoint Second SA"}</button>
      </form> : null}
      <div className="accountChangeStack">
        {data.current_user_sa_slot === "primary" ? <form className="adminSettingsForm saEmailSelectionForm" onSubmit={chooseCommunicationEmail}>
          <h2>Choose Primary Communication E-mail</h2>
          <p>Select one address for GNSRL communication. Both verified addresses remain valid for login and use the same SA password. Changing the selection ends all sessions.</p>
          <div className="saEmailChoices" role="radiogroup" aria-label="Primary communication E-mail">
            {[{
              label: "Primary E-mail",
              value: data.slots.primary.primary_email,
            }, {
              label: "Secondary E-mail",
              value: data.slots.primary.secondary_email,
            }].map((option) => {
              const isSelected = Boolean(option.value) && selectedCommunicationEmail === option.value;
              return <label className={`saEmailChoice ${isSelected ? "selected" : "muted"} ${option.value ? "" : "unavailable"}`} key={option.label}>
                <input checked={isSelected} disabled={!option.value || busy} name="communication_email" onChange={() => setSelectedCommunicationEmail(option.value)} type="radio" value={option.value} />
                <span><strong>{option.label}</strong><small>{option.value || "Not added"}</small></span>
                <i>{isSelected ? "Selected" : option.value ? "Login alias" : "Unavailable"}</i>
              </label>;
            })}
          </div>
          <PasswordEntry autoComplete="current-password" isVisible={visiblePassword === "communication-current"} label="Current password" name="current_password" onToggle={() => togglePassword("communication-current")} passwordRevealSeconds={passwordRevealSeconds} />
          <button disabled={busy || !data.slots.primary.secondary_email || selectedCommunicationEmail === data.slots.primary.primary_email} type="submit">{selectedCommunicationEmail === data.slots.primary.primary_email ? "Current E-mail Selected" : "Use Selected E-mail"}</button>
        </form> : null}
        {data.current_user_sa_slot === "primary" ? <form className="adminSettingsForm" onSubmit={changePrimaryEmail}>
          <h2>Replace Primary E-mail</h2>
          <p>Use this only to replace the selected communication address with a new E-mail address.</p>
          <label><AdminRequiredLabel>New Primary E-mail</AdminRequiredLabel><input autoComplete="email" name="new_email" type="email" required /></label>
          <PasswordEntry autoComplete="current-password" isVisible={visiblePassword === "primary-email-current"} label="Current password" name="current_password" onToggle={() => togglePassword("primary-email-current")} passwordRevealSeconds={passwordRevealSeconds} />
          <label className="adminCheck"><input defaultChecked name="retain_previous" type="checkbox" />Keep the previous Primary as Secondary</label>
          <button disabled={busy} type="submit">Replace Primary E-mail</button>
        </form> : null}
        {data.current_user_sa_slot === "primary" ? <form className="adminSettingsForm" onSubmit={changeSecondaryEmail}>
          <h2>Add / Change Secondary E-mail</h2>
          <p>This address can also be used to sign in. All routine communication continues to the Primary E-mail.</p>
          <label><AdminRequiredLabel>Secondary E-mail</AdminRequiredLabel><input autoComplete="email" defaultValue={data.slots.primary.secondary_email} name="new_email" type="email" required /></label>
          <PasswordEntry autoComplete="current-password" isVisible={visiblePassword === "secondary-email-current"} label="Current password" name="current_password" onToggle={() => togglePassword("secondary-email-current")} passwordRevealSeconds={passwordRevealSeconds} />
          <button disabled={busy} type="submit">Save Secondary E-mail</button>
        </form> : null}
        <form className="adminSettingsForm" onSubmit={changePassword}>
          <h2><KeyRound />Change {currentSlot?.sa_slot === "primary" ? "Primary" : "Second"} SA Password</h2>
          <div className="saAccountIdentity">
            <strong>{currentSlot?.full_name}</strong>
            <span>One SA account has one password.</span>
            <small>This password applies when signing in with {currentSlot?.primary_email}{currentSlot?.secondary_email ? ` or ${currentSlot.secondary_email}` : ""}.</small>
          </div>
          <p>Minimum 8 characters with 1 uppercase, 1 special character and at least 4 digits.</p>
          <PasswordEntry autoComplete="current-password" isVisible={visiblePassword === "password-current"} label="Current password" name="current_password" onToggle={() => togglePassword("password-current")} passwordRevealSeconds={passwordRevealSeconds} />
          <PasswordEntry autoComplete="new-password" isVisible={visiblePassword === "password-new"} label="New password" minLength={8} name="new_password" onToggle={() => togglePassword("password-new")} passwordRevealSeconds={passwordRevealSeconds} />
          <PasswordEntry autoComplete="new-password" isVisible={visiblePassword === "password-confirm"} label="Confirm password" minLength={8} name="confirm_password" onToggle={() => togglePassword("password-confirm")} passwordRevealSeconds={passwordRevealSeconds} />
          <button disabled={busy} type="submit">Change {currentSlot?.sa_slot === "primary" ? "Primary" : "Second"} SA Password</button>
        </form>
      </div>
    </div>
    <div className="rolePermissionActions"><button className="secondary" disabled={busy} onClick={() => void load()} type="button"><RefreshCw />Refresh</button></div>
    {message ? <div className="adminSuccess">{message}</div> : null}{error ? <div className="adminError">{error}</div> : null}
  </section>;
};
