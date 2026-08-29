"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Send, Trash2 } from "lucide-react";
import { getAdminEmailTestSender, getAdminResource, sendAdminContactRouteTest, updateAdminResource } from "../api";
import type { AdminPermission, ContactEmailRoute, ContactInterestOption, ContactSetting, EmailTestRecipient, EmailTestSender } from "../types";
import { EmailTestMemberSelector } from "./EmailTestMemberSelector";

type ContactSettingsPanelProps = {
  isSuperAdmin: boolean;
  permissions: AdminPermission[];
  token: string;
};

const routeLabels: Record<ContactEmailRoute, string> = {
  general: "General Enquiries",
  partnership: "Partnership Enquiries",
  membership: "Membership Enquiries",
};
const routingFields: { route: ContactEmailRoute; key: "email" | "partnership_email" | "membership_email" }[] = [
  { route: "general", key: "email" },
  { route: "partnership", key: "partnership_email" },
  { route: "membership", key: "membership_email" },
];
type FailedTest = { memberId: number; requestId: string };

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

export const ContactSettingsPanel = ({ isSuperAdmin, permissions, token }: ContactSettingsPanelProps) => {
  const [setting, setSetting] = useState(emptyContact);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [testMember, setTestMember] = useState<EmailTestRecipient | null>(null);
  const [testSender, setTestSender] = useState<EmailTestSender | null>(null);
  const [testingRoute, setTestingRoute] = useState<ContactEmailRoute | null>(null);
  const [pickerRoute, setPickerRoute] = useState<ContactEmailRoute | null>(null);
  const [activeTab, setActiveTab] = useState<"details" | "routing" | "interests" | "display">("details");
  const failedTests = useRef(new Map<ContactEmailRoute, FailedTest>());
  const testDialogRef = useRef<HTMLDialogElement>(null);
  const testDialogCloseRef = useRef<HTMLButtonElement>(null);
  const testDialogReturnFocusRef = useRef<HTMLElement | null>(null);
  const canSendTest = isSuperAdmin || permissions.includes("notifications.email.test_send");

  useEffect(() => {
    getAdminResource<ContactSetting>("/admin/contact", token).then(setSetting).catch((reason) => setError(reason.message));
    if (canSendTest) {
      void getAdminEmailTestSender(token).then(setTestSender).catch((reason) => setError(reason instanceof Error ? reason.message : "The System Sender could not be loaded"));
    }
  }, [canSendTest, token]);

  useEffect(() => {
    if (!pickerRoute) return;
    const dialog = testDialogRef.current;
    if (!dialog) return;
    testDialogReturnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    const focusFrame = window.requestAnimationFrame(() => testDialogCloseRef.current?.focus());
    return () => {
      window.cancelAnimationFrame(focusFrame);
      if (dialog.open) dialog.close();
      const returnTarget = testDialogReturnFocusRef.current;
      if (returnTarget?.isConnected) returnTarget.focus();
      testDialogReturnFocusRef.current = null;
    };
  }, [pickerRoute]);

  const closeTestDialog = () => {
    setPickerRoute(null);
    setTestMember(null);
    setError("");
  };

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

  const testRoute = async (route: ContactEmailRoute) => {
    const routeLabel = routeLabels[route];
    if (!testMember) {
      setMessage("");
      setError("Select one Test recipient Member before sending.");
      return;
    }
    const memberSummary = `${testMember.full_name} · Membership ID ${testMember.membership_id} · ${testMember.email}`;
    const senderSummary = testSender?.formatted_sender || testSender?.sender_email || "System Sender not configured";
    if (!window.confirm(`Send the ${routeLabel} Contact route test from ${senderSummary} to ${memberSummary}?`)) return;

    const failed = failedTests.current.get(route);
    const requestId = failed?.memberId === testMember.id ? failed.requestId : crypto.randomUUID();
    setTestingRoute(route);
    setMessage("");
    setError("");
    try {
      const result = await sendAdminContactRouteTest(route, testMember.id, requestId, token);
      if (result.status !== "accepted") {
        failedTests.current.set(route, { memberId: testMember.id, requestId });
        setError(`${routeLabel} Contact route test to ${memberSummary} failed. ${result.detail || "The delivery provider did not accept the test E-mail."}`);
        return;
      }
      failedTests.current.delete(route);
      const resolved = result.recipient_member;
      setMessage(`Accepted by delivery provider from ${result.sender || senderSummary} for ${resolved.full_name} · Membership ID ${resolved.membership_id} · ${result.recipient} using the ${routeLabel} Contact route. Inbox placement, spam filtering, and final delivery can only be confirmed through provider events or recipient receipt.`);
      setPickerRoute(null);
      setTestMember(null);
    } catch (reason) {
      failedTests.current.set(route, { memberId: testMember.id, requestId });
      const detail = reason instanceof Error ? reason.message : "The test E-mail could not be accepted by the delivery provider";
      setError(`${routeLabel} Contact route test to ${memberSummary} failed. ${detail}`);
    } finally {
      setTestingRoute(null);
    }
  };

  return (
    <section className="adminPanel">
      <div className="adminPanelHeading"><div><span>CONTACT SETTINGS</span><h1>Public contact details and interests</h1></div><p>Manage the details and form options shown on Join GNSRL.</p></div>
      <div aria-label="Contact settings sections" className="adminSubTabs" role="tablist"><button aria-controls="contact-panel-details" aria-selected={activeTab === "details"} className={activeTab === "details" ? "active" : ""} id="contact-tab-details" onClick={() => setActiveTab("details")} role="tab" type="button">Details</button><button aria-controls="contact-panel-routing" aria-selected={activeTab === "routing"} className={activeTab === "routing" ? "active" : ""} id="contact-tab-routing" onClick={() => setActiveTab("routing")} role="tab" type="button">E-mail Routing</button><button aria-controls="contact-panel-interests" aria-selected={activeTab === "interests"} className={activeTab === "interests" ? "active" : ""} id="contact-tab-interests" onClick={() => setActiveTab("interests")} role="tab" type="button">Interests</button><button aria-controls="contact-panel-display" aria-selected={activeTab === "display"} className={activeTab === "display" ? "active" : ""} id="contact-tab-display" onClick={() => setActiveTab("display")} role="tab" type="button">Display</button></div>
      <form className="adminSettingsForm contactSettingsForm" onSubmit={handleSubmit}>
        {activeTab === "details" ? <div aria-labelledby="contact-tab-details" className="contactTabPanel" id="contact-panel-details" role="tabpanel">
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
        </div> : null}
        {activeTab === "routing" ? <div aria-labelledby="contact-tab-routing" className="contactRoutingWorkspace contactTabPanel" id="contact-panel-routing" role="tabpanel">
          <div className="contactRoutingGrid">
            {routingFields.map(({ key, route }) => <div className="contactRouteCard" key={route}>
              <label>{routeLabels[route]} E-mail<input type="email" value={setting[key]} onChange={(event) => setSetting({ ...setting, [key]: event.target.value })} /></label>
              {canSendTest ? <button className="adminActionButton secondary contactRouteTestButton" disabled={testingRoute !== null} onClick={() => { setPickerRoute(route); setTestMember(null); setMessage(""); setError(""); }} type="button"><Send />Test E-mail</button> : null}
            </div>)}
          </div>
          {pickerRoute ? <dialog aria-describedby="contact-test-dialog-description" aria-labelledby="contact-test-dialog-title" className="contactTestDialog" onCancel={(event) => { event.preventDefault(); if (testingRoute === null) closeTestDialog(); }} ref={testDialogRef} role="dialog">
              <header><div><small>CONTACT ROUTE TEST</small><h2 id="contact-test-dialog-title">{routeLabels[pickerRoute]}</h2></div><button aria-label="Close member picker" disabled={testingRoute !== null} onClick={closeTestDialog} ref={testDialogCloseRef} type="button">Close</button></header>
              <p id="contact-test-dialog-description">Select one member. The route, Member name, Membership ID, and current Registration E-mail will be confirmed before a real test delivery.</p>
              <p className="contactTestSender"><strong>System Sender</strong><span>{testSender?.formatted_sender || testSender?.sender_email || "Not configured"}</span></p>
              <EmailTestMemberSelector onSelect={(member) => { setTestMember(member); setError(""); }} selected={testMember} token={token} />
              <div className="contactTestDialogActions">
                <button className="adminActionButton secondary" disabled={testingRoute !== null} onClick={closeTestDialog} type="button">Cancel</button>
                <button className="adminActionButton" disabled={!testMember || testingRoute !== null} onClick={() => void testRoute(pickerRoute)} type="button"><Send />{testingRoute === pickerRoute ? "Sending…" : "Confirm & Send Test"}</button>
              </div>
              {error ? <p className="adminError" role="alert">{error}</p> : null}
          </dialog> : null}
        </div> : null}
        {activeTab === "interests" ?
        <div aria-labelledby="contact-tab-interests" className="contactInterestEditor contactTabPanel" id="contact-panel-interests" role="tabpanel">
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
        {activeTab === "display" ? <div aria-labelledby="contact-tab-display" className="contactDisplayControls contactTabPanel" id="contact-panel-display" role="tabpanel"><label className="adminToggle"><input checked={setting.show_address} type="checkbox" onChange={(event) => setSetting({ ...setting, show_address: event.target.checked })} />Show address</label><label className="adminToggle"><input checked={setting.show_mobile} type="checkbox" onChange={(event) => setSetting({ ...setting, show_mobile: event.target.checked })} />Show mobile number</label><label className="adminToggle"><input checked={setting.show_email} type="checkbox" onChange={(event) => setSetting({ ...setting, show_email: event.target.checked })} />Show general E-mail Address</label></div> : null}
        <button className="contactSaveButton" type="submit">Save contact settings</button>
        {message && <small className="adminSuccess" role="status">{message}</small>}
        {error && !pickerRoute ? <small className="adminError" role="alert">{error}</small> : null}
      </form>
    </section>
  );
};
