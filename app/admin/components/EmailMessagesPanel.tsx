"use client";

import { Eye, Pencil, Send } from "lucide-react";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  getAdminResource,
  sendAdminEmailTemplateTest,
  updateAdminResource,
} from "../api";
import type { AdminPermission, EmailMessageTemplate, EmailMessageType, EmailTestRecipient, SystemEmailSetting } from "../types";
import { AdminRequiredLabel } from "./AdminRequiredMark";
import { EmailDeliveryPanel } from "./EmailDeliveryPanel";
import { EmailTestMemberSelector } from "./EmailTestMemberSelector";

type Props = { isSuperAdmin: boolean; permissions: AdminPermission[]; token: string };
type Tab = "configure" | "list" | "sender" | "delivery";
type FlowDetails = {
  label: string;
  trigger: string;
  mandatory: boolean;
  variables: string[];
  rule?: string;
};

const passwordPolicy = "At least 8 characters, including 1 uppercase letter, 1 special character, and 4 digits.";

const flowDetails: Record<string, FlowDetails> = {
  general: {
    label: "General Enquiry",
    trigger: "Public enquiry is saved",
    mandatory: false,
    variables: ["full_name", "email", "mobile", "area_of_interest", "description"],
  },
  membership_approved: {
    label: "Membership Approved",
    trigger: "Membership approval is completed",
    mandatory: false,
    variables: ["full_name", "registration_email", "membership_id", "membership_start_date", "membership_end_date"],
  },
  membership_rejected: {
    label: "Membership Rejected",
    trigger: "Membership application is rejected",
    mandatory: false,
    variables: ["full_name", "registration_email", "rejection_reason"],
  },
  membership_renewal: {
    label: "Renewal Reminder",
    trigger: "Membership enters the configured renewal window",
    mandatory: false,
    variables: ["full_name", "membership_id", "membership_end_date", "renewal_days_remaining", "renewal_url", "support_email"],
  },
  membership_deactivated: {
    label: "Membership Deactivated",
    trigger: "Membership and Admin access are deactivated",
    mandatory: false,
    variables: ["full_name", "membership_id", "deactivation_reason", "support_email"],
  },
  membership_renewal_completed: {
    label: "Renewal Completed",
    trigger: "Membership renewal and payment are completed",
    mandatory: false,
    variables: ["full_name", "membership_id", "membership_start_date", "membership_end_date", "receipt_number", "payment_amount", "payment_currency", "support_email"],
  },
  admin_access_invitation: {
    label: "Admin Access Invitation",
    trigger: "Approved Admin roles are assigned to an eligible member",
    mandatory: true,
    variables: ["full_name", "registration_email", "membership_id", "role_names", "assigned_by_name", "password_setup_url", "setup_link_expiry", "password_rules", "support_email"],
  },
  admin_role_access_confirmation: {
    label: "Admin Role & Access Confirmation",
    trigger: "Password setup completes or Admin access changes",
    mandatory: true,
    variables: ["full_name", "admin_level", "role_names", "permission_list", "approval_scope_list", "access_status", "access_effective_at", "access_change_summary", "access_intro", "login_email_guidance", "admin_login_url", "support_email"],
  },
  admin_password_reset: {
    label: "Admin Password Reset Link",
    trigger: "An administrator requests secure password recovery",
    mandatory: true,
    variables: ["full_name", "password_reset_url", "link_expiry"],
    rule: `The one-time reset link must expire and the replacement password must follow: ${passwordPolicy}`,
  },
  admin_password_changed: {
    label: "Password Changed Confirmation",
    trigger: "An existing administrator password is successfully replaced",
    mandatory: true,
    variables: ["full_name", "password_changed_at", "session_status", "admin_login_url", "support_email"],
    rule: `Always send this confirmation after a successful Admin or Super Admin password change. The password must follow: ${passwordPolicy}`,
  },
};

const defaultVariables = ["full_name", "email", "membership_id"];
const detailsFor = (messageType: string) => flowDetails[messageType] ?? {
  label: messageType,
  trigger: "Configured workflow event",
  mandatory: false,
  variables: defaultVariables,
};
type FailedTest = { memberId: number; requestId: string };
const emptyDraft = {
  message_type: "general" as EmailMessageType,
  name: "General Enquiry",
  subject: "",
  content: "",
  sender_email: "",
  delay_minutes: 0,
  renewal_notice_days: 30,
  renewal_frequency_days: 3,
  is_active: true,
  send_automatically: true,
};
const emptySender: SystemEmailSetting = {
  sender_name: "GNSRL",
  sender_email: "",
  reply_to_email: "",
};
const toDraft = (item: EmailMessageTemplate) => ({
  message_type: item.message_type,
  name: detailsFor(item.message_type).label,
  subject: item.subject,
  content: item.content,
  sender_email: item.sender_email,
  delay_minutes: item.message_type === "membership_deactivated" ? 0 : item.delay_minutes,
  renewal_notice_days: item.renewal_notice_days || 30,
  renewal_frequency_days: item.renewal_frequency_days || 3,
  is_active: detailsFor(item.message_type).mandatory || item.is_active,
  send_automatically: detailsFor(item.message_type).mandatory || item.send_automatically,
});

export const EmailMessagesPanel = ({ isSuperAdmin, permissions, token }: Props) => {
  const [tab, setTab] = useState<Tab>("configure");
  const [items, setItems] = useState<EmailMessageTemplate[]>([]);
  const [draft, setDraft] = useState(emptyDraft);
  const [sender, setSender] = useState<SystemEmailSetting>(emptySender);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [viewing, setViewing] = useState<EmailMessageTemplate | null>(null);
  const [message, setMessage] = useState("");
  const [testMember, setTestMember] = useState<EmailTestRecipient | null>(null);
  const [testingTarget, setTestingTarget] = useState<number | null>(null);
  const [testFeedback, setTestFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const failedTests = useRef(new Map<number, FailedTest>());
  const canEditTemplates = isSuperAdmin || permissions.includes("notifications.template.edit");
  const canControlFlows = isSuperAdmin || permissions.includes("notifications.flow.control");
  const canSendTest = isSuperAdmin || permissions.includes("notifications.email.test_send");
  const canConfigureDelivery = isSuperAdmin || permissions.includes("notifications.sender.configure");

  const refreshSender = useCallback(async () => {
    if (!isSuperAdmin) return;
    try {
      setSender(await getAdminResource<SystemEmailSetting>("/admin/email-settings", token));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The System Sender could not be loaded");
    }
  }, [isSuperAdmin, token]);

  const load = useCallback(async () => {
    try {
      const messages = await getAdminResource<EmailMessageTemplate[]>("/admin/email-messages", token);
      setItems(messages);
      const current = messages.find((item) => item.message_type === "general") || messages[0];
      if (current) {
        setEditingId(current.id);
        setDraft(toDraft(current));
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "E-mail Messages could not be loaded");
      return;
    }
    await refreshSender();
  }, [refreshSender, token]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(initialLoad);
  }, [load]);

  const edit = (item: EmailMessageTemplate) => {
    setEditingId(item.id);
    setDraft(toDraft(item));
    setViewing(null);
    setTab("configure");
    setMessage("");
  };
  const selectSetup = (id: number) => {
    const item = items.find((candidate) => candidate.id === id);
    if (item) edit(item);
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingId || !canEditTemplates) return;
    const mandatory = detailsFor(draft.message_type).mandatory;
    try {
      await updateAdminResource(`/admin/email-messages/${editingId}`, token, {
        ...draft,
        sender_email: sender.sender_email || draft.sender_email,
        is_active: mandatory || draft.is_active,
        send_automatically: mandatory || draft.send_automatically,
      });
      setMessage(`${draft.name} updated.`);
      await load();
      setTab("list");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "E-mail Message could not be saved");
    }
  };
  const saveSender = async (event: FormEvent) => {
    event.preventDefault();
    if (!isSuperAdmin) return;
    try {
      const updated = await updateAdminResource<SystemEmailSetting, SystemEmailSetting>(
        "/admin/email-settings",
        token,
        sender,
      );
      setSender(updated);
      setMessage("System Sender updated for workflow and protected Audit e-mails.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The System Sender could not be saved");
    }
  };

  const sendTest = async (target: number) => {
    if (!testMember) {
      setTestFeedback({ kind: "error", text: "Select one Test recipient Member before sending." });
      return;
    }
    const template = items.find((item) => item.id === target);
    const targetLabel = detailsFor(template?.message_type ?? "").label;
    const senderEmail = template?.resolved_sender_email || sender.sender_email || template?.sender_email || "not configured";
    const memberSummary = `${testMember.full_name} · Membership ID ${testMember.membership_id} · ${testMember.email}`;
    if (!window.confirm(`Send the ${targetLabel} test from ${senderEmail} to ${memberSummary}?`)) return;

    const failed = failedTests.current.get(target);
    const requestId = failed?.memberId === testMember.id ? failed.requestId : crypto.randomUUID();
    setTestingTarget(target);
    setTestFeedback(null);
    try {
      const result = await sendAdminEmailTemplateTest(target, testMember.id, requestId, token);
      if (result.status !== "accepted") {
        failedTests.current.set(target, { memberId: testMember.id, requestId });
        setTestFeedback({ kind: "error", text: `${targetLabel} test to ${memberSummary} failed. ${result.detail || "The delivery provider did not accept the test E-mail."}` });
        return;
      }
      failedTests.current.delete(target);
      const resolved = result.recipient_member;
      setTestFeedback({ kind: "success", text: `Accepted by delivery provider from ${result.sender || senderEmail} for ${resolved.full_name} · Membership ID ${resolved.membership_id} · ${result.recipient} using ${targetLabel}. Inbox placement, spam filtering, and final delivery can only be confirmed through provider events or recipient receipt.` });
    } catch (error) {
      failedTests.current.set(target, { memberId: testMember.id, requestId });
      const detail = error instanceof Error ? error.message : "The test E-mail could not be accepted by the delivery provider";
      setTestFeedback({ kind: "error", text: `${targetLabel} test to ${memberSummary} failed. ${detail}` });
    } finally {
      setTestingTarget(null);
    }
  };

  const configurable = items.filter((item) => !detailsFor(item.message_type).mandatory);
  const mandatory = items.filter((item) => detailsFor(item.message_type).mandatory);
  const selectedDetails = detailsFor(draft.message_type);
  const resolvedSystemSender = items.find((item) => item.resolved_sender_email)?.resolved_sender_email || sender.sender_email;
  const displayedSender = resolvedSystemSender || draft.sender_email;
  const senderEmailLocked = Boolean(sender.sender_email_locked || sender.sender_email.trim());

  return <section className="adminPanel emailMessagesPanel">
    <div className="adminPanelHeading"><div><span>CONTACT &amp; COMMUNICATIONS</span><h1>E-mail Messages</h1></div><p>Manage six configurable Membership and enquiry workflows plus four mandatory Admin access and password-security messages from one System Sender.</p></div>
    <div aria-label="E-mail administration sections" className="adminSubTabs" role="tablist">
      <button aria-controls="email-panel-configure" aria-selected={tab === "configure"} className={tab === "configure" ? "active" : ""} id="email-tab-configure" onClick={() => { setTab("configure"); setViewing(null); }} role="tab" type="button">Configure</button>
      <button aria-controls="email-panel-list" aria-selected={tab === "list"} className={tab === "list" ? "active" : ""} id="email-tab-list" onClick={() => { setTab("list"); setViewing(null); }} role="tab" type="button">Messages</button>
      {isSuperAdmin ? <button aria-controls="email-panel-sender" aria-selected={tab === "sender"} className={tab === "sender" ? "active" : ""} id="email-tab-sender" onClick={() => { setTab("sender"); setViewing(null); }} role="tab" type="button">Sender</button> : null}
      {canConfigureDelivery ? <button aria-controls="email-panel-delivery" aria-selected={tab === "delivery"} className={tab === "delivery" ? "active" : ""} id="email-tab-delivery" onClick={() => { setTab("delivery"); setViewing(null); }} role="tab" type="button">Delivery</button> : null}
    </div>
    {tab === "configure" ? <form aria-labelledby="email-tab-configure" className="adminSettingsForm emailMessageForm" id="email-panel-configure" onSubmit={save} role="tabpanel">
      <div className="adminEditorTitle"><div><h2>Configure Message</h2><p>Workflow identities and triggers are fixed. All four Admin access and password-security messages are mandatory and cannot be switched off.</p></div></div>
      <label>E-mail Setup<select value={editingId ?? ""} onChange={(event) => selectSetup(Number(event.target.value))}>
        <optgroup label={`Configurable Membership & Enquiry (${configurable.length})`}>{configurable.map((item) => <option key={item.id} value={item.id}>{detailsFor(item.message_type).label}</option>)}</optgroup>
        <optgroup label={`Mandatory Admin Access & Password Security (${mandatory.length})`}>{mandatory.map((item) => <option key={item.id} value={item.id}>{detailsFor(item.message_type).label}</option>)}</optgroup>
      </select></label>
      <label>Message name<input readOnly value={draft.name} /></label>
      <label>Workflow trigger<input readOnly value={selectedDetails.trigger} /></label>
      <label>System Sender E-mail<input readOnly value={displayedSender} /><small>Verify a different delivery mailbox under Delivery to replace this address for every workflow.</small></label>
      {draft.message_type === "membership_renewal" ? <>
        <label>Start Renewal E-mails Before<select disabled={!canControlFlows} value={draft.renewal_notice_days} onChange={(event) => setDraft({ ...draft, renewal_notice_days: Number(event.target.value) })}><option value={30}>30 days before</option><option value={45}>45 days before</option><option value={60}>60 days before</option></select><small>The first reminder is queued when the member enters this renewal window.</small></label>
        <label>Renewal E-mail Frequency<select disabled={!canControlFlows} value={draft.renewal_frequency_days} onChange={(event) => setDraft({ ...draft, renewal_frequency_days: Number(event.target.value) })}><option value={1}>Every 1 day</option><option value={3}>Every 3 days</option><option value={5}>Every 5 days</option></select><small>Reminders repeat until the membership is renewed or expires.</small></label>
      </> : draft.message_type === "membership_deactivated" ? <label>Delivery timing<input readOnly value="Immediate after deactivation" /><small>The message is queued as soon as the member-deactivation transaction is completed.</small></label> : <label><AdminRequiredLabel>Delay in minutes</AdminRequiredLabel><input disabled={!canControlFlows} required min={0} max={600} step={1} type="number" value={draft.delay_minutes} onChange={(event) => setDraft({ ...draft, delay_minutes: Math.min(600, Math.max(0, Number(event.target.value))) })} /><small>0 queues immediately. Maximum delay is 600 minutes.</small></label>}
      <label className="emailMessageSubject"><AdminRequiredLabel>Subject</AdminRequiredLabel><input disabled={!canEditTemplates} required value={draft.subject} onChange={(event) => setDraft({ ...draft, subject: event.target.value })} /></label>
      <label className="emailMessageBody"><AdminRequiredLabel>E-mail Content</AdminRequiredLabel><textarea disabled={!canEditTemplates} required rows={10} value={draft.content} onChange={(event) => setDraft({ ...draft, content: event.target.value })} /></label>
      <p className="adminTemplateVariables">Template variables: {selectedDetails.variables.map((variable) => <code key={variable}>{`{${variable}}`}</code>)}</p>
      {selectedDetails.rule ? <p className="emailPasswordRule"><strong>Password-security rule</strong><span>{selectedDetails.rule}</span></p> : null}
      {selectedDetails.mandatory ? <p className="adminNotice">Mandatory security workflow: it is always active and sent automatically after the related access transaction.</p> : null}
      <label className="adminToggle"><input checked={selectedDetails.mandatory || draft.is_active} disabled={!canControlFlows || selectedDetails.mandatory} onChange={(event) => setDraft({ ...draft, is_active: event.target.checked })} type="checkbox" />{selectedDetails.mandatory ? "Always active" : "Active message"}</label>
      <label className="adminToggle"><input checked={selectedDetails.mandatory || draft.send_automatically} disabled={!canControlFlows || selectedDetails.mandatory} onChange={(event) => setDraft({ ...draft, send_automatically: event.target.checked })} type="checkbox" />{selectedDetails.mandatory ? "Always sent automatically" : "Send automatically when this workflow event occurs"}</label>
      <button disabled={!editingId || !canEditTemplates} type="submit">Save Message Setup</button>
    </form> : null}
    {tab === "list" ? <div aria-labelledby="email-tab-list" className="emailMessagesListPanel" id="email-panel-list" role="tabpanel">
      {canSendTest ? <div className="emailTestToolbar">
        <EmailTestMemberSelector onSelect={(member) => { setTestMember(member); setTestFeedback(null); }} selected={testMember} token={token} />
        <p className="emailTestGuidance"><strong>Real single-member provider acceptance test</strong><small>Select one member, then use a Message-row Test action. The template, Member name, Membership ID, current Registration E-mail, and resolved System Sender are confirmed before the acceptance attempt.</small></p>
        {testFeedback ? <p className={testFeedback.kind === "success" ? "adminSuccess" : "adminError"} role={testFeedback.kind === "success" ? "status" : "alert"}>{testFeedback.text}</p> : null}
      </div> : null}
      <div className="emailMessageTable adminDataTable">
      <div className="adminDataHeader"><span>Message</span><span>Subject</span><span>Sender</span><span>Schedule</span><span>Status</span><span>Actions</span></div>
      {items.map((item) => {
        const details = detailsFor(item.message_type);
        return <article key={item.id}><strong>{details.label}</strong><span>{item.subject}</span><span>{item.resolved_sender_email || sender.sender_email || item.sender_email || "Not configured"}</span><span>{item.message_type === "membership_renewal" ? `${item.renewal_notice_days} days before · every ${item.renewal_frequency_days} day${item.renewal_frequency_days === 1 ? "" : "s"}` : item.message_type === "membership_deactivated" || item.delay_minutes === 0 ? "Immediate" : `${item.delay_minutes} min`}</span><i>{details.mandatory ? "Mandatory · Auto" : item.is_active ? `Active${item.send_automatically ? " · Auto" : " · Manual"}` : "Inactive"}</i><div className="adminRowActions"><button aria-label={`View ${details.label}`} onClick={() => setViewing(item)} type="button"><Eye /></button><button aria-label={`Edit ${details.label}`} disabled={!canEditTemplates} onClick={() => edit(item)} type="button"><Pencil /></button>{canSendTest ? <button aria-label={`Send Test E-mail for ${details.label}`} disabled={!testMember || testingTarget !== null} onClick={() => void sendTest(item.id)} type="button"><Send /></button> : null}</div></article>;
      })}
      </div>
      {viewing ? <div className="adminRecordViewer"><header><div><small>{detailsFor(viewing.message_type).mandatory ? "MANDATORY ADMIN SECURITY" : "CONFIGURABLE WORKFLOW"}</small><h2>{viewing.subject}</h2></div><button className="secondary" disabled={!canEditTemplates} onClick={() => edit(viewing)} type="button"><Pencil />Edit</button></header><p>From: {viewing.resolved_sender_email || sender.sender_email || viewing.sender_email || "Not configured"} · Trigger: {detailsFor(viewing.message_type).trigger}</p><pre>{viewing.content}</pre></div> : null}
    </div> : null}
    {tab === "sender" && isSuperAdmin ? <form aria-labelledby="email-tab-sender" className="adminSettingsForm emailMessageForm systemSenderForm" id="email-panel-sender" onSubmit={saveSender} role="tabpanel">
      <div className="adminEditorTitle"><div><h2>System Sender</h2><p>This verified identity sends all workflow messages, Admin onboarding messages and protected Audit archive notifications.</p></div></div>
      <label><AdminRequiredLabel>Sender name</AdminRequiredLabel><input required value={sender.sender_name} onChange={(event) => setSender({ ...sender, sender_name: event.target.value })} /><small>Name displayed in the From field of every system message.</small></label>
      <label><AdminRequiredLabel>Sender E-mail Address</AdminRequiredLabel><input readOnly={senderEmailLocked} required type="email" value={sender.sender_email} onChange={(event) => setSender({ ...sender, sender_email: event.target.value })} /><small>{senderEmailLocked ? "This follows the active verified Delivery mailbox. Verify a new mailbox under Delivery to replace it everywhere." : "Verify the Delivery mailbox to lock it as the Sender for every system workflow."}</small></label>
      <label>Reply-to E-mail Address<input type="email" value={sender.reply_to_email} onChange={(event) => setSender({ ...sender, reply_to_email: event.target.value })} /><small>Leave blank when replies should return to the System Sender.</small></label>
      <button type="submit">Save System Sender</button>
    </form> : null}
    {tab === "delivery" && canConfigureDelivery ? <div aria-labelledby="email-tab-delivery" id="email-panel-delivery" role="tabpanel"><EmailDeliveryPanel onActivated={refreshSender} token={token} /></div> : null}
    {message ? <div className="adminNotice" role="status">{message}</div> : null}
  </section>;
};
