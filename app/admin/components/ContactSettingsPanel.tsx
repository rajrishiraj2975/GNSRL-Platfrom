"use client";

import { FormEvent, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { getAdminResource, updateAdminResource } from "../api";
import type { ContactInterestOption, ContactSetting } from "../types";

type ContactSettingsPanelProps = { token: string };

const emptyContact: ContactSetting = {
  address: "",
  mobile: "",
  email: "",
  partnership_email: "",
  membership_email: "",
  response_note: "",
  interest_options: [],
  show_address: false,
  show_mobile: false,
  show_email: false,
};

const moveOption = (items: ContactInterestOption[], from: number, to: number) => {
  if (to < 0 || to >= items.length) return items;
  const next = [...items];
  const moving = next[from];
  if (!moving) return items;
  next[from] = next[to] as ContactInterestOption;
  next[to] = moving;
  return next;
};

export const ContactSettingsPanel = ({ token }: ContactSettingsPanelProps) => {
  const [setting, setSetting] = useState(emptyContact);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"details" | "routing" | "interests" | "display">("details");

  useEffect(() => {
    getAdminResource<ContactSetting>("/admin/contact", token).then(setSetting).catch((reason) => setError(reason.message));
  }, [token]);

  const updateOption = (index: number, patch: Partial<ContactInterestOption>) => {
    setSetting((current) => ({
      ...current,
      interest_options: current.interest_options.map((option, optionIndex) => optionIndex === index ? { ...option, ...patch } : option),
    }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      const saved = await updateAdminResource<ContactSetting, ContactSetting>("/admin/contact", token, setting);
      setSetting(saved);
      setMessage("Contact settings saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Contact settings could not be saved.");
    }
  };

  return (
    <section className="adminPanel">
      <div className="adminPanelHeading"><div><span>CONTACT SETTINGS</span><h1>Public contact details and interests</h1></div><p>Manage the details and form options shown on Join GNSRL.</p></div>
      <div className="adminSubTabs"><button className={activeTab === "details" ? "active" : ""} onClick={() => setActiveTab("details")} type="button">Details</button><button className={activeTab === "routing" ? "active" : ""} onClick={() => setActiveTab("routing")} type="button">E-mail Routing</button><button className={activeTab === "interests" ? "active" : ""} onClick={() => setActiveTab("interests")} type="button">Interests</button><button className={activeTab === "display" ? "active" : ""} onClick={() => setActiveTab("display")} type="button">Display</button></div>
      <form className="adminSettingsForm contactSettingsForm" onSubmit={handleSubmit}>
        {activeTab === "details" ? <>
        <div className="contactSettingBlock">
          <label>Address<textarea rows={3} value={setting.address} onChange={(event) => setSetting({ ...setting, address: event.target.value })} /></label>
          <label className="adminToggle"><input checked={setting.show_address} type="checkbox" onChange={(event) => setSetting({ ...setting, show_address: event.target.checked })} />Show address</label>
        </div>
        <div className="contactSettingColumns">
          <div className="contactSettingBlock">
            <label>Mobile number<input value={setting.mobile} onChange={(event) => setSetting({ ...setting, mobile: event.target.value })} /></label>
          </div>
          <div className="contactSettingBlock">
            <label>E-mail Address<input type="email" value={setting.email} onChange={(event) => setSetting({ ...setting, email: event.target.value })} /></label>
          </div>
        </div>
        <label>Response note<input value={setting.response_note} onChange={(event) => setSetting({ ...setting, response_note: event.target.value })} placeholder="For example: We usually reply within 3 to 5 working days." /></label>
        </> : null}
        {activeTab === "routing" ? <div className="contactSettingColumns"><label>General Enquiries E-mail<input type="email" value={setting.email} onChange={(event) => setSetting({ ...setting, email: event.target.value })} /></label><label>Partnership Enquiries E-mail<input type="email" value={setting.partnership_email} onChange={(event) => setSetting({ ...setting, partnership_email: event.target.value })} /></label><label>Membership Enquiries E-mail<input type="email" value={setting.membership_email} onChange={(event) => setSetting({ ...setting, membership_email: event.target.value })} /></label></div> : null}
        {activeTab === "interests" ?
        <div className="contactInterestEditor">
          <div className="contactEditorHeading"><div><strong>Areas of interest</strong><small>Controls the public form dropdown and display order.</small></div><button type="button" onClick={() => setSetting({ ...setting, interest_options: [...setting.interest_options, { id: `interest_${Date.now()}`, label: "New interest", is_enabled: true }] })}><Plus />Add option</button></div>
          {setting.interest_options.map((option, index) => (
            <div className="contactInterestRow" key={option.id}>
              <input aria-label={`Interest option ${index + 1}`} value={option.label} onChange={(event) => updateOption(index, { label: event.target.value })} />
              <label className="adminToggle"><input checked={option.is_enabled} type="checkbox" onChange={(event) => updateOption(index, { is_enabled: event.target.checked })} />Enabled</label>
              <div className="contactInterestActions">
                <button aria-label="Move option up" disabled={index === 0} type="button" onClick={() => setSetting({ ...setting, interest_options: moveOption(setting.interest_options, index, index - 1) })}><ArrowUp /></button>
                <button aria-label="Move option down" disabled={index === setting.interest_options.length - 1} type="button" onClick={() => setSetting({ ...setting, interest_options: moveOption(setting.interest_options, index, index + 1) })}><ArrowDown /></button>
                <button aria-label="Remove option" className="danger" type="button" onClick={() => setSetting({ ...setting, interest_options: setting.interest_options.filter((_, optionIndex) => optionIndex !== index) })}><Trash2 /></button>
              </div>
            </div>
          ))}
        </div>
        : null}
        {activeTab === "display" ? <div className="contactDisplayControls"><label className="adminToggle"><input checked={setting.show_address} type="checkbox" onChange={(event) => setSetting({ ...setting, show_address: event.target.checked })} />Show address</label><label className="adminToggle"><input checked={setting.show_mobile} type="checkbox" onChange={(event) => setSetting({ ...setting, show_mobile: event.target.checked })} />Show mobile number</label><label className="adminToggle"><input checked={setting.show_email} type="checkbox" onChange={(event) => setSetting({ ...setting, show_email: event.target.checked })} />Show general E-mail Address</label></div> : null}
        <button className="contactSaveButton" type="submit">Save contact settings</button>
        {message && <small className="adminSuccess" role="status">{message}</small>}
        {error && <small className="adminError" role="alert">{error}</small>}
      </form>
    </section>
  );
};
