import { randomUUID } from "node:crypto";
import { firstRow, numberValue, rows, stringValue } from "./database";
import { ApiError, integerValue, json, optionalString, readJson, requiredString } from "./http";
import {
  appendPaymentAdjustment,
  assertMemberCanRenew,
  cancelRenewal,
  completeRenewal,
  createDueRenewalCase,
  MembershipDomainError,
  recordRenewalPayment,
  reopenCancelledRenewal,
  startRenewal,
  type PaymentAdjustment,
  type PaymentInput,
  type PaymentRecord,
  type RenewalCase,
  type RenewableMemberStatus,
} from "./modules/membership";
import { authorize, requirePermission } from "./security";
import { executeAuditedMutation } from "./transactionalEvents";

const now = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);

const domain = <Value>(operation: () => Value): Value => {
  try { return operation(); }
  catch (error) {
    if (!(error instanceof MembershipDomainError)) throw error;
    const conflicts = new Set([
      "INVALID_RENEWAL_TRANSITION", "DUPLICATE_TRANSACTION_REFERENCE", "MEMBER_REACTIVATION_REQUIRED",
      "MEMBER_RESTORE_REQUIRED", "PAYMENT_NOT_SETTLED", "RENEWAL_BACKDATE_NOT_ALLOWED",
    ]);
    throw new ApiError(conflicts.has(error.code) ? 409 : 422, error.message);
  }
};

const memberStatus = (row: Record<string, unknown>): RenewableMemberStatus => {
  if (Boolean(Number(row.is_deleted ?? 0))) return "deleted";
  if (!Boolean(Number(row.is_active ?? 0))) return "deactivated";
  if (stringValue(row.end_date as never) < today()) return "expired";
  const days = Math.ceil((new Date(`${stringValue(row.end_date as never)}T00:00:00Z`).getTime() - Date.now()) / 86_400_000);
  return days <= 45 ? "near_renewal" : "active";
};

const renewalCase = (row: Record<string, unknown>): RenewalCase => ({
  id: String(row.id),
  memberId: Number(row.member_id),
  sourceTermId: `member-${row.member_id}-${row.previous_end_date}`,
  sourceTermEndDate: String(row.previous_end_date),
  version: Number(row.version ?? 1),
  previousCaseId: row.previous_case_id ? String(row.previous_case_id) : undefined,
  status: String(row.status) as RenewalCase["status"],
  tenureMonths: Number(row.tenure_months) || undefined,
  proposedEffectiveDate: String(row.renewal_start_date || "") || undefined,
  paymentRecordId: row.payment_id ? String(row.payment_id) : undefined,
  paymentStatus: String(row.payment_status || "pending") as RenewalCase["paymentStatus"],
  renewedStartDate: String(row.renewal_start_date || "") || undefined,
  renewedEndDate: String(row.renewal_end_date || "") || undefined,
  createdAt: String(row.started_at).replace(" ", "T") + (String(row.started_at).includes("Z") ? "" : "Z"),
  updatedAt: String(row.updated_at).replace(" ", "T") + (String(row.updated_at).includes("Z") ? "" : "Z"),
  completedAt: row.completed_at ? String(row.completed_at).replace(" ", "T") + "Z" : undefined,
  cancelledAt: row.cancelled_at ? String(row.cancelled_at).replace(" ", "T") + "Z" : undefined,
  cancellationReason: String(row.notes || "") || undefined,
});

const renewalSelect = `SELECT renewals.*, members.membership_id, members.full_name, members.email,
  members.is_active, members.is_deleted, members.end_date AS member_end_date,
  payments.id AS payment_id, payments.amount_minor, payments.currency, payments.payment_method,
  payments.payment_reference, payments.receipt_number, payments.paid_at, payments.waiver_reason
 FROM membership_renewals AS renewals
 JOIN members ON members.id = renewals.member_id
 LEFT JOIN membership_payments AS payments ON payments.id = (
   SELECT MAX(latest_payment.id) FROM membership_payments AS latest_payment
   WHERE latest_payment.renewal_id = renewals.id
 )`;

const view = (row: Record<string, unknown>) => ({
  id: Number(row.id), member_id: Number(row.member_id), membership_id: String(row.membership_id),
  full_name: String(row.full_name), email: String(row.email), status: String(row.status),
  previous_end_date: String(row.previous_end_date), renewal_start_date: String(row.renewal_start_date),
  renewal_end_date: String(row.renewal_end_date), tenure_months: Number(row.tenure_months),
  payment_status: String(row.payment_status), amount_minor: Number(row.amount_minor ?? 0),
  payment_id: row.payment_id ? Number(row.payment_id) : null,
  currency: String(row.currency ?? ""), payment_method: String(row.payment_method ?? ""),
  payment_reference: String(row.payment_reference ?? ""), receipt_number: String(row.receipt_number ?? ""),
  paid_at: String(row.paid_at ?? ""), waiver_reason: String(row.waiver_reason ?? ""),
  notes: String(row.notes ?? ""), started_at: String(row.started_at), completed_at: String(row.completed_at ?? ""),
  cancelled_at: String(row.cancelled_at ?? ""), version: Number(row.version ?? 1),
});

const loadRenewal = async (id: number) => firstRow(`${renewalSelect} WHERE renewals.id = ?`, [id]);

const executeTransition = async (
  id: number,
  allowedStatuses: RenewalCase["status"][],
  conflictMessage: string,
  operation: () => Promise<unknown>,
) => {
  try {
    return await operation();
  } catch (error) {
    const latest = await firstRow("SELECT status FROM membership_renewals WHERE id = ?", [id]);
    if (latest && !allowedStatuses.includes(String(latest.status) as RenewalCase["status"])) {
      throw new ApiError(409, conflictMessage);
    }
    throw error;
  }
};

export const handleAdminRenewalRoutes = async (request: Request, path: string) => {
  if (request.method === "GET" && path === "admin/renewals") {
    const user = await authorize(request); requirePermission(user, "membership.renewal.view");
    const status = new URL(request.url).searchParams.get("status");
    const items = status
      ? await rows(`${renewalSelect} WHERE renewals.status = ? ORDER BY renewals.updated_at DESC`, [status])
      : await rows(`${renewalSelect} ORDER BY renewals.updated_at DESC`);
    return json(items.map((item) => view(item as Record<string, unknown>)));
  }

  if (request.method === "POST" && path === "admin/renewals") {
    const user = await authorize(request); requirePermission(user, "membership.renewal.start");
    const body = await readJson(request);
    const memberId = integerValue(body.member_id, "Member", 1, Number.MAX_SAFE_INTEGER);
    const tenureMonths = integerValue(body.tenure_months, "Renewal duration", 1, 120, 12);
    const effectiveDate = requiredString(body.effective_date, "Effective date", 10, 10);
    const notes = optionalString(body.notes, 2_000);
    const member = await firstRow("SELECT * FROM members WHERE id = ?", [memberId]);
    if (!member) throw new ApiError(404, "Member not found");
    domain(() => assertMemberCanRenew(memberStatus(member as Record<string, unknown>)));
    if (await firstRow("SELECT id FROM membership_renewals WHERE member_id = ? AND status IN ('due_soon', 'awaiting_payment', 'ready')", [memberId])) {
      throw new ApiError(409, "This member already has an open renewal");
    }
    const previous = await firstRow("SELECT * FROM membership_renewals WHERE member_id = ? AND status = 'cancelled' ORDER BY version DESC, id DESC LIMIT 1", [memberId]);
    const timestamp = now();
    const base = previous
      ? domain(() => reopenCancelledRenewal(renewalCase(previous as Record<string, unknown>), { id: randomUUID(), tenureMonths, proposedEffectiveDate: effectiveDate, createdAt: timestamp }))
      : domain(() => startRenewal(createDueRenewalCase({ id: randomUUID(), memberId, sourceTermId: `member-${memberId}-${member.end_date}`, sourceTermEndDate: String(member.end_date), createdAt: timestamp }), { tenureMonths, proposedEffectiveDate: effectiveDate, changedAt: timestamp }));
    try {
      await executeAuditedMutation({
        statements: [{
          sql: `INSERT INTO membership_renewals(
            member_id, status, version, previous_case_id, previous_start_date, previous_end_date,
            renewal_start_date, renewal_end_date, tenure_months, payment_status, notes, started_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, 'pending', ?, ?)`,
          args: [memberId, base.status, base.version, previous ? Number(previous.id) : null, String(member.start_date), String(member.end_date), effectiveDate, tenureMonths, notes, user.id],
        }],
        user, request,
        audit: { action: "Started renewal", area: "Membership Renewals", summary: `${user.full_name || user.username} started the renewal for ${member.full_name}.`, method: "POST", path, targetId: String(memberId) },
      });
    } catch (error) {
      if (await firstRow("SELECT id FROM membership_renewals WHERE member_id = ? AND status IN ('due_soon', 'awaiting_payment', 'ready')", [memberId])) {
        throw new ApiError(409, "This member already has an open renewal");
      }
      throw error;
    }
    const created = await firstRow(`${renewalSelect} WHERE renewals.member_id = ? ORDER BY renewals.id DESC LIMIT 1`, [memberId]);
    return json(view(created as Record<string, unknown>), 201);
  }

  const paymentMatch = path.match(/^admin\/renewals\/(\d+)\/payments$/);
  if (request.method === "POST" && paymentMatch) {
    const user = await authorize(request); requirePermission(user, "membership.renewal.record_payment");
    const id = Number(paymentMatch[1]);
    const current = await loadRenewal(id);
    if (!current) throw new ApiError(404, "Renewal not found");
    const body = await readJson(request);
    const status = requiredString(body.status, "Payment status", 4, 12) as PaymentInput["status"];
    if (status !== "paid" && status !== "waived") {
      throw new ApiError(422, "Payment status must be Paid or Waived");
    }
    const timestamp = now();
    const input: PaymentInput = status === "paid" ? {
      id: randomUUID(), status, amountMinor: integerValue(body.amount_minor, "Payment amount", 1, Number.MAX_SAFE_INTEGER),
      currency: requiredString(body.currency, "Currency", 3, 3), paymentMethod: requiredString(body.payment_method, "Payment method", 2, 100),
      paymentDate: requiredString(body.paid_at, "Payment date", 10, 10), transactionReference: requiredString(body.payment_reference, "Payment reference", 2, 200),
      receiptNumber: requiredString(body.receipt_number, "Receipt number", 2, 200), notes: optionalString(body.notes, 2_000),
      proofDocumentId: optionalString(body.proof_document_url, 1_000), recordedAt: timestamp,
    } : status === "waived" ? { id: randomUUID(), status, waiverReason: requiredString(body.waiver_reason, "Waiver reason", 3, 1_000), notes: optionalString(body.notes, 2_000), recordedAt: timestamp }
      : { id: randomUUID(), status: "pending", notes: optionalString(body.notes, 2_000), recordedAt: timestamp };
    const known = new Set((await rows("SELECT payment_reference FROM membership_payments WHERE payment_reference != ''")).map((item) => String(item.payment_reference)));
    const result = domain(() => recordRenewalPayment(renewalCase(current as Record<string, unknown>), input, known));
    await executeTransition(id, ["awaiting_payment"], "Payment has already been recorded for this renewal", () => executeAuditedMutation({
      statements: [
        { sql: "UPDATE membership_renewals SET status = CASE WHEN status = 'awaiting_payment' THEN ? ELSE NULL END, payment_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", args: [result.renewalCase.status, result.payment.status, id] },
        { sql: `INSERT INTO membership_payments(renewal_id, payment_status, amount_minor, currency, payment_method, payment_reference, receipt_number, paid_at, waiver_reason, notes, proof_document_url, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, args: [id, result.payment.status, result.payment.amountMinor, result.payment.currency, result.payment.paymentMethod, result.payment.transactionReference, result.payment.receiptNumber, result.payment.paymentDate, result.payment.waiverReason, result.payment.notes, result.payment.proofDocumentId, user.id] },
      ],
      user, request,
      audit: { action: "Recorded payment", area: "Membership Renewals", summary: `${user.full_name || user.username} recorded ${result.payment.status} payment evidence for renewal #${id}.`, method: "POST", path, targetId: String(id) },
    }));
    return json(view((await loadRenewal(id)) as Record<string, unknown>), 201);
  }

  const completeMatch = path.match(/^admin\/renewals\/(\d+)\/complete$/);
  if (request.method === "POST" && completeMatch) {
    const user = await authorize(request); requirePermission(user, "membership.renewal.complete");
    const id = Number(completeMatch[1]);
    const current = await loadRenewal(id);
    if (!current) throw new ApiError(404, "Renewal not found");
    const completed = domain(() => completeRenewal(renewalCase(current as Record<string, unknown>), { completedOn: today(), completedAt: now() }));
    await executeTransition(id, ["ready"], "This renewal has already been completed or is no longer ready", () => executeAuditedMutation({
      statements: [
        { sql: "UPDATE membership_renewals SET status = CASE WHEN status = 'ready' THEN 'completed' ELSE NULL END, renewal_start_date = ?, renewal_end_date = ?, completed_by = ?, completed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?", args: [completed.renewedStartDate!, completed.renewedEndDate!, user.id, id] },
        { sql: "UPDATE members SET renewed_on = ?, end_date = ?, tenure_months = ?, is_active = 1, deactivated_at = NULL, deactivation_reason = '' WHERE id = ?", args: [today(), completed.renewedEndDate!, completed.tenureMonths!, Number(current.member_id)] },
      ],
      user, request,
      audit: { action: "Completed renewal", area: "Membership Renewals", summary: `${user.full_name || user.username} completed renewal #${id} for ${current.full_name}.`, method: "POST", path, targetId: String(id) },
      outbox: [{ eventKey: `membership-renewal-completed:${id}`, eventType: "email.workflow", aggregateType: "membership_renewal", aggregateId: id, payload: { messageType: "membership_renewal_completed", recipient: String(current.email), values: { full_name: String(current.full_name), membership_id: String(current.membership_id), membership_start_date: completed.renewedStartDate!, membership_end_date: completed.renewedEndDate!, payment_amount: (Number(current.amount_minor ?? 0) / 100).toFixed(2), payment_currency: String(current.currency || ""), receipt_number: String(current.receipt_number || "") } } }],
    }));
    return json(view((await loadRenewal(id)) as Record<string, unknown>));
  }

  const cancelMatch = path.match(/^admin\/renewals\/(\d+)\/cancel$/);
  if (request.method === "POST" && cancelMatch) {
    const user = await authorize(request); requirePermission(user, "membership.renewal.cancel");
    const id = Number(cancelMatch[1]); const current = await loadRenewal(id);
    if (!current) throw new ApiError(404, "Renewal not found");
    const body = await readJson(request); const reason = requiredString(body.reason, "Cancellation reason", 3, 1_000);
    const cancelled = domain(() => cancelRenewal(renewalCase(current as Record<string, unknown>), { reason, cancelledAt: now() }));
    await executeTransition(id, ["due_soon", "awaiting_payment", "ready"], "This renewal has already been completed or cancelled", () => executeAuditedMutation({
      statements: [{ sql: "UPDATE membership_renewals SET status = CASE WHEN status IN ('due_soon', 'awaiting_payment', 'ready') THEN ? ELSE NULL END, notes = ?, cancelled_by = ?, cancelled_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?", args: [cancelled.status, reason, user.id, id] }],
      user, request,
      audit: { action: "Cancelled renewal", area: "Membership Renewals", summary: `${user.full_name || user.username} cancelled renewal #${id}: ${reason}`, method: "POST", path, targetId: String(id) },
    }));
    return json(view((await loadRenewal(id)) as Record<string, unknown>));
  }

  const adjustmentMatch = path.match(/^admin\/renewals\/(\d+)\/payments\/(\d+)\/adjustments$/);
  if (request.method === "POST" && adjustmentMatch) {
    const user = await authorize(request); requirePermission(user, "membership.renewal.correct_payment");
    const renewalId = Number(adjustmentMatch[1]); const paymentId = Number(adjustmentMatch[2]);
    const payment = await firstRow("SELECT * FROM membership_payments WHERE id = ? AND renewal_id = ?", [paymentId, renewalId]);
    if (!payment) throw new ApiError(404, "Payment not found");
    const existingRows = await rows("SELECT * FROM membership_payment_adjustments WHERE payment_id = ? ORDER BY id", [paymentId]);
    const paymentValue: PaymentRecord = { id: String(payment.id), status: String(payment.payment_status) as PaymentRecord["status"], amountMinor: numberValue(payment.amount_minor), currency: stringValue(payment.currency), paymentMethod: stringValue(payment.payment_method), paymentDate: stringValue(payment.paid_at), transactionReference: stringValue(payment.payment_reference), receiptNumber: stringValue(payment.receipt_number), waiverReason: stringValue(payment.waiver_reason), notes: stringValue(payment.notes), proofDocumentId: stringValue(payment.proof_document_url), recordedAt: `${stringValue(payment.recorded_at).replace(" ", "T")}Z` };
    const adjustments: PaymentAdjustment[] = existingRows.map((item) => ({ id: String(item.id), paymentRecordId: String(paymentId), kind: String(item.adjustment_kind) as PaymentAdjustment["kind"], amountDeltaMinor: Number(item.amount_delta_minor), currency: paymentValue.currency, reason: String(item.reason), reference: String(item.reference), createdAt: `${String(item.recorded_at).replace(" ", "T")}Z` }));
    const body = await readJson(request); const kind = requiredString(body.kind, "Adjustment type", 6, 12) as PaymentAdjustment["kind"];
    const next = domain(() => appendPaymentAdjustment(paymentValue, adjustments, { id: randomUUID(), kind, amountDeltaMinor: kind === "reversal" ? undefined : Number(body.amount_delta_minor), reason: requiredString(body.reason, "Adjustment reason", 3, 1_000), reference: optionalString(body.reference, 200), createdAt: now() }));
    const adjustment = next[next.length - 1];
    await executeAuditedMutation({
      statements: [{ sql: "INSERT INTO membership_payment_adjustments(payment_id, adjustment_kind, amount_delta_minor, reason, reference, recorded_by) VALUES (?, ?, ?, ?, ?, ?)", args: [paymentId, adjustment.kind, adjustment.amountDeltaMinor, adjustment.reason, adjustment.reference, user.id] }],
      user, request,
      audit: { action: "Corrected payment", area: "Membership Renewals", summary: `${user.full_name || user.username} appended a ${adjustment.kind} to payment #${paymentId}.`, method: "POST", path, targetId: String(paymentId) },
    });
    return json({ status: "recorded", adjustment });
  }

  return undefined;
};
