"use client";

import { Eye, EyeOff, KeyRound, Mail } from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { LoadingImage } from "../../components/LoadingImage";
import type { AdminSetupDetails } from "../api";
import { AdminRequiredLabel } from "./AdminRequiredMark";

type AuthView = "login" | "forgot" | "reset" | "setup";

type AdminAuthFormProps = {
  initialResetToken?: string;
  initialSetupToken?: string;
  onForgotPassword?: (username: string) => Promise<{ message: string; reset_url?: string }>;
  onLoadSetup?: (token: string) => Promise<AdminSetupDetails>;
  onResetPassword?: (token: string, password: string) => Promise<{ message: string }>;
  onSetupPassword?: (token: string, password: string, confirmation: string) => Promise<{ message: string }>;
  onSubmit: (username: string, password: string, terminateExisting?: boolean) => Promise<void>;
  passwordRevealSeconds?: number;
};

export const AdminAuthForm = ({
  initialResetToken = "",
  initialSetupToken = "",
  onForgotPassword,
  onLoadSetup,
  onResetPassword,
  onSetupPassword,
  onSubmit,
  passwordRevealSeconds = 2,
}: AdminAuthFormProps) => {
  const [view, setView] = useState<AuthView>(initialSetupToken ? "setup" : initialResetToken ? "reset" : "login");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(Boolean(initialSetupToken));
  const [showPassword, setShowPassword] = useState(false);
  const [resetToken, setResetToken] = useState(initialResetToken);
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [resetComplete, setResetComplete] = useState(false);
  const [setupDetails, setSetupDetails] = useState<AdminSetupDetails | null>(null);
  const [activeCredentials, setActiveCredentials] = useState<{ username: string; password: string } | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);

  useEffect(() => {
    let active = true;
    if (view !== "setup" || !initialSetupToken || !onLoadSetup) return () => { active = false; };
    void onLoadSetup(initialSetupToken)
      .then((details) => { if (active) setSetupDetails(details); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "This Admin setup link is not valid"); })
      .finally(() => { if (active) setIsSubmitting(false); });
    return () => { active = false; };
  }, [initialSetupToken, onLoadSetup, view]);

  const revealPassword = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    setShowPassword(true);
    hideTimer.current = setTimeout(() => setShowPassword(false), Math.max(1, passwordRevealSeconds) * 1000);
  };

  const changeView = (nextView: AuthView) => {
    setView(nextView);
    setError("");
    setMessage("");
    setShowPassword(false);
    setNewPassword("");
    setConfirmation("");
    setResetComplete(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setIsSubmitting(true);
    setError("");
    setMessage("");
    try {
      if (view === "forgot") {
        const response = await onForgotPassword?.(String(formData.get("username")));
        setMessage(response?.message || "If the account exists, a reset link has been sent.");
        if (response?.reset_url) {
          const url = new URL(response.reset_url, window.location.origin);
          const token = url.searchParams.get("reset_token") || "";
          setResetToken(token);
          setView("reset");
        }
      } else if (view === "reset" || view === "setup") {
        const password = String(formData.get("password"));
        const confirmationValue = String(formData.get("confirmation"));
        const digitCount = (password.match(/[0-9]/g) ?? []).length;
        if (password.length < 8 || !/[A-Z]/.test(password) || !/[^\p{L}\p{N}\s]/u.test(password) || digitCount < 4) {
          throw new Error("Use at least 8 characters, including 1 uppercase letter, 1 special character, and 4 digits.");
        }
        if (password !== confirmationValue) throw new Error("Passwords do not match");
        const response = view === "setup"
          ? await onSetupPassword?.(initialSetupToken, password, confirmationValue)
          : await onResetPassword?.(resetToken, password);
        setMessage(response?.message || (view === "setup"
          ? "Admin access activated. You can now log in."
          : "Password reset successfully. You can now log in."));
        setResetComplete(true);
        window.history.replaceState({}, "", window.location.pathname);
      } else {
        const credentials = { username: String(formData.get("username")), password: String(formData.get("password")) };
        setActiveCredentials(credentials);
        await onSubmit(credentials.username, credentials.password);
      }
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Unable to continue");
    } finally {
      setIsSubmitting(false);
    }
  };

  const heading = view === "forgot" ? "Reset your password" : view === "setup" ? "Create your Admin password" : view === "reset" ? "Choose a new password" : "Welcome back";
  const copy = view === "forgot"
    ? "Enter the registered E-mail Address. We will send a secure reset link."
    : view === "reset" || view === "setup"
      ? "Enter and confirm a new password. It becomes active immediately after the checks pass."
      : "Enter your GNSRL administrator credentials.";

  const passwordChecks = [
    { label: "At least 8 characters", met: newPassword.length >= 8 },
    { label: "1 uppercase letter", met: /[A-Z]/.test(newPassword) },
    { label: "1 special character", met: /[^\p{L}\p{N}\s]/u.test(newPassword) },
    { label: "At least 4 digits", met: (newPassword.match(/[0-9]/g) ?? []).length >= 4 },
    { label: "Passwords match", met: confirmation.length > 0 && newPassword === confirmation },
  ];

  return (
    <main className="adminAuthPage">
      <form className="adminAuthCard" onSubmit={handleSubmit}>
        <div className="adminAuthBrand"><LoadingImage priority src="/images/shared/brand/gnsrl-primary-logo.png" alt="GNSRL" /><span>GNSRL<small>Administration</small></span></div>
        <div className="adminEyebrow">{view === "forgot" ? "ACCOUNT RECOVERY" : view === "setup" ? "ADMIN ACTIVATION" : view === "reset" ? "SECURE RESET" : "ADMIN LOGIN"}</div>
        <h1>{heading}</h1><p>{copy}</p>
        {view === "setup" && setupDetails ? <div className="adminSetupIdentity"><strong>{setupDetails.full_name}</strong><span>{setupDetails.registration_email}</span><small>Membership ID: {setupDetails.membership_id}</small></div> : null}
        {view !== "reset" && view !== "setup" ? <label><AdminRequiredLabel>E-mail Address</AdminRequiredLabel><div className="adminAuthInput"><Mail /><input autoComplete="email" name="username" type="email" required /></div></label> : null}
        {view !== "forgot" && !resetComplete ? <label><AdminRequiredLabel>Password</AdminRequiredLabel><div className="adminAuthInput"><KeyRound /><input autoComplete={view === "login" ? "current-password" : "new-password"} disabled={view === "setup" && !setupDetails} name="password" onChange={view === "reset" || view === "setup" ? (event) => setNewPassword(event.target.value) : undefined} type={showPassword ? "text" : "password"} minLength={8} required /><button aria-label={showPassword ? "Hide password" : "Show password temporarily"} onClick={() => showPassword ? setShowPassword(false) : revealPassword()} title={`Show for ${passwordRevealSeconds} seconds`} type="button">{showPassword ? <EyeOff /> : <Eye />}</button></div></label> : null}
        {(view === "reset" || view === "setup") && !resetComplete ? <><label><AdminRequiredLabel>Confirm password</AdminRequiredLabel><div className="adminAuthInput"><KeyRound /><input autoComplete="new-password" disabled={view === "setup" && !setupDetails} name="confirmation" onChange={(event) => setConfirmation(event.target.value)} type={showPassword ? "text" : "password"} minLength={8} required /></div></label><div className="adminPasswordPolicy" aria-live="polite"><strong>Password must include:</strong><ul>{passwordChecks.map((check) => <li aria-label={`${check.label}: ${check.met ? "met" : "not met"}`} className={check.met ? "met" : ""} key={check.label}>{check.label}</li>)}</ul></div></> : null}
        {error ? <div className="adminError">{error}{(error.toLowerCase().includes("session is already active") || error.toLowerCase().includes("user already logged in")) && activeCredentials ? <button className="adminTerminateSession" onClick={() => void onSubmit(activeCredentials.username, activeCredentials.password, true)} type="button">Terminate existing session and log in here</button> : null}</div> : null}{message ? <div className="adminSuccess">{message}</div> : null}
        {!resetComplete ? <button className="adminAuthSubmit" disabled={isSubmitting || (view === "setup" && !setupDetails)} type="submit">{isSubmitting ? "Please wait…" : view === "forgot" ? "Send Reset Link" : view === "setup" ? "Create Password & Activate" : view === "reset" ? "Reset Password" : "Log In"}</button> : null}
        <div className="adminAuthLinks">{view === "login" ? <button onClick={() => changeView("forgot")} type="button">Forgot password?</button> : <button onClick={() => changeView("login")} type="button">Back to login</button>}</div>
      </form>
    </main>
  );
};
