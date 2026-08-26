"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { createAdminResource, getAdminResource } from "../api";
import type { MembershipRecord, MembershipRenewalRecord } from "../types";
import { AdminRequiredLabel } from "./AdminRequiredMark";

type Props = { token: string };
type Tab = "open" | "completed" | "cancelled";

const today = () => new Date().toISOString().slice(0, 10);
const openStatuses = new Set(["due_soon", "awaiting_payment", "ready"]);

export const RenewalsPanel = ({ token }: Props) => {
  const [tab, setTab] = useState<Tab>("open");
  const [renewals, setRenewals] = useState<MembershipRenewalRecord[]>([]);
  const [members, setMembers] = useState<MembershipRecord[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<"paid" | "waived">("paid");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [items, active, inactive] = await Promise.all([
      getAdminResource<MembershipRenewalRecord[]>("/admin/renewals", token),
      getAdminResource<MembershipRecord[]>("/admin/members?status=existing", token),
      getAdminResource<MembershipRecord[]>("/admin/members?status=inactive", token),
    ]);
    const unique = new Map([...active, ...inactive]
      .filter((member) => !member.is_deleted && member.is_active)
      .map((member) => [member.id, member]));
    return { items, members: [...unique.values()] };
  }, [token]);

  useEffect(() => {
    let active = true;
    void load()
      .then((loaded) => {
        if (!active) return;
        setRenewals(loaded.items);
        setMembers(loaded.members);
      })
      .catch((error) => { if (active) setMessage(error instanceof Error ? error.message : "Renewals could not be loaded"); });
    return () => { active = false; };
  }, [load]);
  const visible = useMemo(() => renewals.filter((item) => tab === "open"
    ? openStatuses.has(item.status)
    : item.status === tab), [renewals, tab]);
  const selected = renewals.find((item) => item.id === selectedId) ?? null;

  const run = async (operation: () => Promise<unknown>, notice: string) => {
    setBusy(true); setMessage("");
    try {
      await operation();
      const loaded = await load();
      setRenewals(loaded.items); setMembers(loaded.members); setMessage(notice);
    }
    catch (error) { setMessage(error instanceof Error ? error.message : "Renewal action could not be completed"); }
    finally { setBusy(false); }
  };

  const start = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void run(() => createAdminResource("/admin/renewals", token, {
      member_id: Number(values.get("member_id")),
      tenure_months: Number(values.get("tenure_months")),
      effective_date: String(values.get("effective_date")),
      notes: String(values.get("notes")),
    }), "Renewal started. Record payment or an approved waiver next.");
    event.currentTarget.reset();
  };

  const recordPayment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    const values = new FormData(event.currentTarget);
    const amount = Number(values.get("amount"));
    void run(() => createAdminResource(`/admin/renewals/${selected.id}/payments`, token, paymentStatus === "paid" ? {
      status: "paid", amount_minor: Math.round(amount * 100), currency: values.get("currency"),
      payment_method: values.get("payment_method"), payment_reference: values.get("payment_reference"),
      receipt_number: values.get("receipt_number"), paid_at: values.get("paid_at"), notes: values.get("notes"),
    } : { status: "waived", waiver_reason: values.get("waiver_reason"), notes: values.get("notes") }),
    "Payment evidence recorded. The renewal is ready for completion.");
  };

  const cancel = (item: MembershipRenewalRecord) => {
    const reason = window.prompt(`Why is renewal #${item.id} being cancelled?`)?.trim();
    if (!reason) return;
    void run(() => createAdminResource(`/admin/renewals/${item.id}/cancel`, token, { reason }), "Renewal cancelled; its history remains available.");
  };

  const adjust = (item: MembershipRenewalRecord) => {
    const kind = window.prompt("Adjustment type: correction, refund or reversal", "correction")?.trim();
    if (!kind || !["correction", "refund", "reversal"].includes(kind)) return;
    const reason = window.prompt("Reason for this immutable adjustment")?.trim();
    if (!reason) return;
    const amount = kind === "reversal" ? undefined : Number(window.prompt("Amount change (use a negative value for refund)", "0"));
    if (!item.payment_id) return;
    void run(() => createAdminResource(`/admin/renewals/${item.id}/payments/${item.payment_id}/adjustments`, token, {
      kind, reason, amount_delta_minor: amount === undefined ? undefined : Math.round(amount * 100),
    }), "Payment adjustment appended without changing the original record.");
  };

  return <section className="adminPanel renewalPanel">
    <div className="adminPanelHeading"><div><span>MEMBERSHIP</span><h1>Renewals</h1></div><p>Start a renewal, preserve payment evidence and complete the new membership term through a controlled workflow.</p></div>
    <div className="adminSubTabs"><button className={tab === "open" ? "active" : ""} onClick={() => { setTab("open"); setSelectedId(null); }} type="button">Open ({renewals.filter((item) => openStatuses.has(item.status)).length})</button><button className={tab === "completed" ? "active" : ""} onClick={() => { setTab("completed"); setSelectedId(null); }} type="button">Completed ({renewals.filter((item) => item.status === "completed").length})</button><button className={tab === "cancelled" ? "active" : ""} onClick={() => { setTab("cancelled"); setSelectedId(null); }} type="button">Cancelled ({renewals.filter((item) => item.status === "cancelled").length})</button></div>
    {tab === "open" && !selected ? <form className="adminSettingsForm renewalStartForm" onSubmit={start}><h2>Start Renewal</h2><label><AdminRequiredLabel>Member</AdminRequiredLabel><select name="member_id" required defaultValue=""><option disabled value="">Select member</option>{members.map((member) => <option key={member.id} value={member.id}>{member.membership_id} · {member.full_name} · ends {member.end_date}</option>)}</select></label><label><AdminRequiredLabel>Effective date</AdminRequiredLabel><input defaultValue={today()} name="effective_date" required type="date" /></label><label><AdminRequiredLabel>Duration</AdminRequiredLabel><select defaultValue={12} name="tenure_months"><option value={6}>6 months</option><option value={12}>12 months</option><option value={24}>24 months</option><option value={36}>36 months</option></select></label><label>Notes<textarea name="notes" rows={2} /></label><button disabled={busy} type="submit">Start Renewal</button></form> : null}
    {!selected ? <div className="adminDataTable renewalTable"><div className="adminDataHeader"><span>Member</span><span>Current End</span><span>New Term</span><span>Payment</span><span>Status</span><span>Action</span></div>{visible.map((item) => <article key={item.id}><strong>{item.full_name}<small>{item.membership_id} · v{item.version}</small></strong><span>{item.previous_end_date}</span><span>{item.renewal_start_date}{item.renewal_end_date ? ` → ${item.renewal_end_date}` : ` · ${item.tenure_months} months`}</span><span>{item.payment_status}{item.amount_minor ? ` · ${(item.amount_minor / 100).toFixed(2)} ${item.currency}` : ""}</span><i>{item.status.replaceAll("_", " ")}</i><div className="adminRowActions"><button onClick={() => setSelectedId(item.id)} type="button">Open</button></div></article>)}{!visible.length ? <p className="adminEmpty">No renewals in this view.</p> : null}</div> : null}
    {selected ? <div className="adminRecordViewer renewalEditor"><header><div><small>RENEWAL #{selected.id}</small><h2>{selected.full_name}</h2><p>{selected.membership_id} · {selected.status.replaceAll("_", " ")}</p></div><button className="secondary" onClick={() => setSelectedId(null)} type="button">Back</button></header>{selected.status === "awaiting_payment" ? <form className="adminSettingsForm renewalPaymentForm" onSubmit={recordPayment}><label>Payment status<select value={paymentStatus} onChange={(event) => setPaymentStatus(event.target.value as "paid" | "waived")}><option value="paid">Paid</option><option value="waived">Waived</option></select></label>{paymentStatus === "paid" ? <><label>Amount<input min="0.01" name="amount" required step="0.01" type="number" /></label><label>Currency<input defaultValue="INR" maxLength={3} name="currency" required /></label><label>Method<input name="payment_method" required /></label><label>Transaction reference<input name="payment_reference" required /></label><label>Receipt number<input name="receipt_number" required /></label><label>Paid on<input defaultValue={today()} name="paid_at" required type="date" /></label></> : <label>Waiver reason<textarea minLength={3} name="waiver_reason" required rows={2} /></label>}<label>Notes<textarea name="notes" rows={2} /></label><button disabled={busy} type="submit">Record Payment</button></form> : null}{selected.status === "ready" ? <div className="renewalDecision"><p>Payment evidence is settled. Completing this renewal updates the member end date and queues the Renewal Completed E-mail.</p><button disabled={busy} onClick={() => void run(() => createAdminResource(`/admin/renewals/${selected.id}/complete`, token), "Renewal completed and confirmation queued.")} type="button">Complete Renewal</button></div> : null}{openStatuses.has(selected.status) ? <button className="dangerButton" disabled={busy} onClick={() => cancel(selected)} type="button">Cancel Renewal</button> : null}{selected.status === "completed" && selected.payment_status === "paid" ? <button className="secondary" disabled={busy} onClick={() => adjust(selected)} type="button">Append Payment Adjustment</button> : null}</div> : null}
    {message ? <div className="adminNotice" role="status">{message}</div> : null}
  </section>;
};
