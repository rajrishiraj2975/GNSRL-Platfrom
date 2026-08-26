"use client";

import { Eye, EyeOff } from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { createAdminResource, getAdminResource, updateAdminResource } from "../api";
import type { AdminUiSettings, AdminUserSetting, UserChangeRequest } from "../types";
import { AdminRequiredLabel } from "./AdminRequiredMark";

type Props = { token: string; settings: AdminUiSettings; onUserChange: (user: AdminUserSetting) => void };

export const UserProfilePanel = ({ token, settings, onUserChange }: Props) => {
  const [user, setUser] = useState<AdminUserSetting | null>(null);
  const [message, setMessage] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { void getAdminResource<AdminUserSetting>("/admin/profile", token).then(setUser); }, [token]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const reveal = () => {
    if (timer.current) clearTimeout(timer.current);
    setShowPasswords(true);
    timer.current = setTimeout(() => setShowPasswords(false), settings.password_reveal_seconds * 1000);
  };

  const saveDetails = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!user) return;
    const values = new FormData(event.currentTarget);
    try {
      const saved = await updateAdminResource<object, AdminUserSetting>("/admin/profile", token, { full_name: values.get("full_name"), mobile: values.get("mobile") });
      setUser(saved); onUserChange(saved);
      setMessage("Account details updated.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to save account details"); }
  };

  const requestChange = async (event: FormEvent<HTMLFormElement>, changeType: Extract<UserChangeRequest["change_type"], "display_name" | "password">) => {
    event.preventDefault();
    const form = event.currentTarget; const values = new FormData(form);
    try {
      await createAdminResource<object, UserChangeRequest>("/admin/profile/change-request", token, { change_type: changeType, value: values.get("value"), current_password: values.get("current_password") });
      form.reset(); setShowPasswords(false); setMessage(`${changeType.replaceAll("_", " ")} change sent for approval.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to submit this change"); }
  };

  if (!user) return <p className="adminEmpty">Loading your account…</p>;
  return (
    <section className="adminPanel userProfilePanel">
      <div className="adminPanelHeading"><div><span>YOUR ACCOUNT</span><h1>User profile</h1></div><p>Update personal details and submit protected identity changes for approval.</p></div>
      <div className="accountProfileGrid">
        <form className="adminSettingsForm" onSubmit={saveDetails}>
          <h2>Personal details</h2>
          <label><AdminRequiredLabel>Full name</AdminRequiredLabel><input defaultValue={user.full_name} name="full_name" required /></label>
          <label>Mobile number<input defaultValue={user.mobile} name="mobile" /></label>
          <label>Primary Login E-mail<input disabled value={user.username} /></label>
          <label>Secondary Login E-mail<input disabled value={user.secondary_email || "Not configured"} /><small>{user.sa_slot === "primary" ? "Use Protected Access > Super Admins for the Primary SA exception." : "Registration E-mail changes are completed by a Super Admin from the Members editor."}</small></label>
          <button type="submit">Save Personal Details</button>
        </form>
        <div className="accountChangeStack">
          <form className="adminSettingsForm" onSubmit={(event) => void requestChange(event, "display_name")}><h2>Public display name</h2><label><AdminRequiredLabel>Display name</AdminRequiredLabel><input defaultValue={user.display_name} name="value" required /></label><button type="submit">Request Display Name</button></form>
          <form className="adminSettingsForm" onSubmit={(event) => void requestChange(event, "password")}><h2>Change password</h2><p>Use at least 8 characters with 1 uppercase letter, 1 special character and at least 4 digits. Passwords are securely hashed and cannot be retrieved. Use the eye control to temporarily view the values you enter.</p><label><AdminRequiredLabel>Current password</AdminRequiredLabel><div className="profilePasswordField"><input name="current_password" type={showPasswords ? "text" : "password"} required /><button aria-label="Temporarily show entered passwords" onClick={() => showPasswords ? setShowPasswords(false) : reveal()} type="button">{showPasswords ? <EyeOff /> : <Eye />}</button></div></label><label><AdminRequiredLabel>New password</AdminRequiredLabel><input minLength={8} name="value" type={showPasswords ? "text" : "password"} required /></label><button type="submit">Request Password Change</button></form>
        </div>
      </div>
      {message ? <div className="adminNotice">{message}</div> : null}
    </section>
  );
};
