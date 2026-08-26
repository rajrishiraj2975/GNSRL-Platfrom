export const renewalCaseStatuses = ["due_soon", "awaiting_payment", "ready", "completed", "cancelled"] as const;

export type RenewalCaseStatus = typeof renewalCaseStatuses[number];
export type PaymentStatus = "pending" | "paid" | "waived";
export type PaymentAdjustmentKind = "correction" | "refund" | "reversal";
export type RenewableMemberStatus = "active" | "near_renewal" | "expired" | "deactivated" | "deleted";

export class MembershipDomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "MembershipDomainError";
  }
}

export interface RenewalCase {
  readonly id: string;
  readonly memberId: number;
  readonly sourceTermId: string;
  readonly sourceTermEndDate: string;
  readonly version: number;
  readonly previousCaseId?: string;
  readonly status: RenewalCaseStatus;
  readonly tenureMonths?: number;
  readonly proposedEffectiveDate?: string;
  readonly paymentRecordId?: string;
  readonly paymentStatus?: PaymentStatus;
  readonly renewedStartDate?: string;
  readonly renewedEndDate?: string;
  readonly cancellationReason?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly completedAt?: string;
  readonly cancelledAt?: string;
}

export interface PaidPaymentInput {
  readonly id: string;
  readonly status: "paid";
  readonly amountMinor: number;
  readonly currency: string;
  readonly paymentMethod: string;
  readonly paymentDate: string;
  readonly transactionReference: string;
  readonly receiptNumber: string;
  readonly notes?: string;
  readonly proofDocumentId?: string;
  readonly recordedAt: string;
}

export interface WaivedPaymentInput {
  readonly id: string;
  readonly status: "waived";
  readonly waiverReason: string;
  readonly notes?: string;
  readonly recordedAt: string;
}

export interface PendingPaymentInput {
  readonly id: string;
  readonly status: "pending";
  readonly notes?: string;
  readonly recordedAt: string;
}

export type PaymentInput = PaidPaymentInput | WaivedPaymentInput | PendingPaymentInput;

export interface PaymentRecord {
  readonly id: string;
  readonly status: PaymentStatus;
  readonly amountMinor: number;
  readonly currency: string;
  readonly paymentMethod: string;
  readonly paymentDate: string;
  readonly transactionReference: string;
  readonly receiptNumber: string;
  readonly waiverReason: string;
  readonly notes: string;
  readonly proofDocumentId: string;
  readonly recordedAt: string;
}

export interface PaymentAdjustmentInput {
  readonly id: string;
  readonly kind: PaymentAdjustmentKind;
  readonly amountDeltaMinor?: number;
  readonly reason: string;
  readonly reference?: string;
  readonly createdAt: string;
}

export interface PaymentAdjustment {
  readonly id: string;
  readonly paymentRecordId: string;
  readonly kind: PaymentAdjustmentKind;
  readonly amountDeltaMinor: number;
  readonly currency: string;
  readonly reason: string;
  readonly reference: string;
  readonly createdAt: string;
}

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
const isoDateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

const requiredText = (value: string, label: string, maximum = 200) => {
  const normalized = value.trim();
  if (!normalized || normalized.length > maximum) {
    throw new MembershipDomainError("INVALID_TEXT", `${label} is required`);
  }
  return normalized;
};

const assertIsoDate = (value: string, label: string) => {
  if (!isoDatePattern.test(value)) {
    throw new MembershipDomainError("INVALID_DATE", `${label} must use YYYY-MM-DD`);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new MembershipDomainError("INVALID_DATE", `${label} is not a valid calendar date`);
  }
  return value;
};

const assertIsoDateTime = (value: string, label: string) => {
  if (!isoDateTimePattern.test(value) || Number.isNaN(Date.parse(value))) {
    throw new MembershipDomainError("INVALID_DATE_TIME", `${label} must be an ISO date and time`);
  }
  return value;
};

const dateFromIso = (value: string) => new Date(`${value}T00:00:00.000Z`);
const isoFromDate = (value: Date) => value.toISOString().slice(0, 10);

const addDays = (value: string, days: number) => {
  const date = dateFromIso(value);
  date.setUTCDate(date.getUTCDate() + days);
  return isoFromDate(date);
};

const addMonthsClamped = (value: string, months: number) => {
  const source = dateFromIso(value);
  const targetMonthStart = new Date(Date.UTC(source.getUTCFullYear(), source.getUTCMonth() + months, 1));
  const lastTargetDay = new Date(Date.UTC(
    targetMonthStart.getUTCFullYear(),
    targetMonthStart.getUTCMonth() + 1,
    0,
  )).getUTCDate();
  targetMonthStart.setUTCDate(Math.min(source.getUTCDate(), lastTargetDay));
  return isoFromDate(targetMonthStart);
};

const validateTenure = (tenureMonths: number) => {
  if (!Number.isInteger(tenureMonths) || tenureMonths < 1 || tenureMonths > 120) {
    throw new MembershipDomainError("INVALID_TENURE", "Renewal duration must be between 1 and 120 months");
  }
  return tenureMonths;
};

const assertStatus = (renewalCase: RenewalCase, allowed: RenewalCaseStatus[], operation: string) => {
  if (!allowed.includes(renewalCase.status)) {
    throw new MembershipDomainError(
      "INVALID_RENEWAL_TRANSITION",
      `${operation} is not allowed while the renewal is ${renewalCase.status.replaceAll("_", " ")}`,
    );
  }
};

export const assertMemberCanRenew = (status: RenewableMemberStatus) => {
  if (status === "deactivated") {
    throw new MembershipDomainError(
      "MEMBER_REACTIVATION_REQUIRED",
      "A manually deactivated member must be reactivated before renewal",
    );
  }
  if (status === "deleted") {
    throw new MembershipDomainError(
      "MEMBER_RESTORE_REQUIRED",
      "A deleted member must be restored before renewal",
    );
  }
};

export const createDueRenewalCase = (input: Omit<RenewalCase,
  "status" | "version" | "updatedAt" | "tenureMonths" | "proposedEffectiveDate"
  | "paymentRecordId" | "paymentStatus" | "renewedStartDate" | "renewedEndDate"
  | "cancellationReason" | "completedAt" | "cancelledAt"
>) : RenewalCase => {
  requiredText(input.id, "Renewal case ID");
  requiredText(input.sourceTermId, "Source term ID");
  assertIsoDate(input.sourceTermEndDate, "Source term end date");
  assertIsoDateTime(input.createdAt, "Created at");
  if (!Number.isInteger(input.memberId) || input.memberId < 1) {
    throw new MembershipDomainError("INVALID_MEMBER", "A valid member is required");
  }
  return {
    ...input,
    status: "due_soon",
    version: 1,
    updatedAt: input.createdAt,
  };
};

export const startRenewal = (
  renewalCase: RenewalCase,
  input: { tenureMonths: number; proposedEffectiveDate: string; changedAt: string },
): RenewalCase => {
  assertStatus(renewalCase, ["due_soon"], "Starting a renewal");
  return {
    ...renewalCase,
    status: "awaiting_payment",
    tenureMonths: validateTenure(input.tenureMonths),
    proposedEffectiveDate: assertIsoDate(input.proposedEffectiveDate, "Proposed effective date"),
    updatedAt: assertIsoDateTime(input.changedAt, "Changed at"),
  };
};

export const reopenCancelledRenewal = (
  cancelledCase: RenewalCase,
  input: {
    id: string;
    tenureMonths: number;
    proposedEffectiveDate: string;
    createdAt: string;
  },
): RenewalCase => {
  assertStatus(cancelledCase, ["cancelled"], "Reopening a renewal");
  return {
    id: requiredText(input.id, "Renewal case ID"),
    memberId: cancelledCase.memberId,
    sourceTermId: cancelledCase.sourceTermId,
    sourceTermEndDate: cancelledCase.sourceTermEndDate,
    version: cancelledCase.version + 1,
    previousCaseId: cancelledCase.id,
    status: "awaiting_payment",
    tenureMonths: validateTenure(input.tenureMonths),
    proposedEffectiveDate: assertIsoDate(input.proposedEffectiveDate, "Proposed effective date"),
    createdAt: assertIsoDateTime(input.createdAt, "Created at"),
    updatedAt: input.createdAt,
  };
};

export const validatePaymentRecord = (input: PaymentInput): PaymentRecord => {
  const base = {
    id: requiredText(input.id, "Payment ID"),
    notes: (input.notes ?? "").trim(),
    recordedAt: assertIsoDateTime(input.recordedAt, "Recorded at"),
  };
  if (base.notes.length > 2_000) {
    throw new MembershipDomainError("INVALID_PAYMENT_NOTES", "Payment notes are too long");
  }

  if (input.status === "pending") {
    return {
      ...base,
      status: "pending",
      amountMinor: 0,
      currency: "",
      paymentMethod: "",
      paymentDate: "",
      transactionReference: "",
      receiptNumber: "",
      waiverReason: "",
      proofDocumentId: "",
    };
  }

  if (input.status === "waived") {
    return {
      ...base,
      status: "waived",
      amountMinor: 0,
      currency: "",
      paymentMethod: "waived",
      paymentDate: "",
      transactionReference: "",
      receiptNumber: "",
      waiverReason: requiredText(input.waiverReason, "Waiver reason", 1_000),
      proofDocumentId: "",
    };
  }

  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor < 1) {
    throw new MembershipDomainError("INVALID_PAYMENT_AMOUNT", "Paid amount must be a positive minor-unit integer");
  }
  const currency = input.currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new MembershipDomainError("INVALID_CURRENCY", "Payment currency must be a three-letter ISO code");
  }
  return {
    ...base,
    status: "paid",
    amountMinor: input.amountMinor,
    currency,
    paymentMethod: requiredText(input.paymentMethod, "Payment method"),
    paymentDate: assertIsoDate(input.paymentDate, "Payment date"),
    transactionReference: requiredText(input.transactionReference, "Transaction reference"),
    receiptNumber: requiredText(input.receiptNumber, "Receipt number"),
    waiverReason: "",
    proofDocumentId: (input.proofDocumentId ?? "").trim(),
  };
};

export const recordRenewalPayment = (
  renewalCase: RenewalCase,
  input: PaymentInput,
  knownTransactionReferences: ReadonlySet<string> = new Set(),
): { renewalCase: RenewalCase; payment: PaymentRecord } => {
  assertStatus(renewalCase, ["awaiting_payment"], "Recording payment");
  const payment = validatePaymentRecord(input);
  const normalizedReference = payment.transactionReference.toLowerCase();
  const transactionIsKnown = [...knownTransactionReferences]
    .some((reference) => reference.trim().toLowerCase() === normalizedReference);
  if (payment.status === "paid" && transactionIsKnown) {
    throw new MembershipDomainError(
      "DUPLICATE_TRANSACTION_REFERENCE",
      "This transaction reference is already attached to another payment",
    );
  }
  return {
    payment,
    renewalCase: {
      ...renewalCase,
      status: payment.status === "pending" ? "awaiting_payment" : "ready",
      paymentRecordId: payment.id,
      paymentStatus: payment.status,
      updatedAt: payment.recordedAt,
    },
  };
};

export const calculateRenewalPeriod = (input: {
  currentEndDate: string;
  completedOn: string;
  proposedEffectiveDate: string;
  tenureMonths: number;
}) => {
  const currentEndDate = assertIsoDate(input.currentEndDate, "Current membership end date");
  const completedOn = assertIsoDate(input.completedOn, "Completion date");
  const proposedEffectiveDate = assertIsoDate(input.proposedEffectiveDate, "Proposed effective date");
  const tenureMonths = validateTenure(input.tenureMonths);
  const firstDateAfterCurrentTerm = addDays(currentEndDate, 1);
  const isBeforeOrOnExpiry = completedOn <= currentEndDate;

  if (!isBeforeOrOnExpiry && proposedEffectiveDate < firstDateAfterCurrentTerm) {
    throw new MembershipDomainError(
      "RENEWAL_BACKDATE_NOT_ALLOWED",
      "An expired membership cannot be renewed into the expired gap",
    );
  }
  if (!isBeforeOrOnExpiry && proposedEffectiveDate > completedOn) {
    throw new MembershipDomainError(
      "FUTURE_EFFECTIVE_DATE",
      "An expired membership renewal cannot start after its completion date",
    );
  }

  const startDate = isBeforeOrOnExpiry ? firstDateAfterCurrentTerm : proposedEffectiveDate;
  const endDate = addMonthsClamped(addDays(startDate, -1), tenureMonths);
  return { startDate, endDate, tenureMonths } as const;
};

export const completeRenewal = (
  renewalCase: RenewalCase,
  input: { completedOn: string; completedAt: string },
): RenewalCase => {
  assertStatus(renewalCase, ["ready"], "Completing a renewal");
  if (!renewalCase.tenureMonths || !renewalCase.proposedEffectiveDate || !renewalCase.paymentRecordId) {
    throw new MembershipDomainError("INCOMPLETE_RENEWAL", "Renewal term and payment details are incomplete");
  }
  if (renewalCase.paymentStatus !== "paid" && renewalCase.paymentStatus !== "waived") {
    throw new MembershipDomainError("PAYMENT_NOT_SETTLED", "Payment must be Paid or Waived before renewal completion");
  }
  const period = calculateRenewalPeriod({
    currentEndDate: renewalCase.sourceTermEndDate,
    completedOn: input.completedOn,
    proposedEffectiveDate: renewalCase.proposedEffectiveDate,
    tenureMonths: renewalCase.tenureMonths,
  });
  const completedAt = assertIsoDateTime(input.completedAt, "Completed at");
  return {
    ...renewalCase,
    status: "completed",
    renewedStartDate: period.startDate,
    renewedEndDate: period.endDate,
    completedAt,
    updatedAt: completedAt,
  };
};

export const cancelRenewal = (
  renewalCase: RenewalCase,
  input: { reason: string; cancelledAt: string },
): RenewalCase => {
  assertStatus(renewalCase, ["due_soon", "awaiting_payment", "ready"], "Cancelling a renewal");
  const cancelledAt = assertIsoDateTime(input.cancelledAt, "Cancelled at");
  return {
    ...renewalCase,
    status: "cancelled",
    cancellationReason: requiredText(input.reason, "Cancellation reason", 1_000),
    cancelledAt,
    updatedAt: cancelledAt,
  };
};

export const paymentBalanceMinor = (
  payment: PaymentRecord,
  adjustments: readonly PaymentAdjustment[],
) => payment.amountMinor + adjustments
  .filter((adjustment) => adjustment.paymentRecordId === payment.id)
  .reduce((total, adjustment) => total + adjustment.amountDeltaMinor, 0);

export const appendPaymentAdjustment = (
  payment: PaymentRecord,
  existing: readonly PaymentAdjustment[],
  input: PaymentAdjustmentInput,
): readonly PaymentAdjustment[] => {
  if (payment.status !== "paid") {
    throw new MembershipDomainError("PAYMENT_NOT_ADJUSTABLE", "Only a Paid record can receive financial adjustments");
  }
  if (existing.some((adjustment) => adjustment.id === input.id)) {
    throw new MembershipDomainError("DUPLICATE_ADJUSTMENT", "Payment adjustment IDs cannot be reused");
  }
  const currentBalance = paymentBalanceMinor(payment, existing);
  const amountDeltaMinor = input.kind === "reversal" ? -currentBalance : input.amountDeltaMinor;
  if (typeof amountDeltaMinor !== "number" || !Number.isSafeInteger(amountDeltaMinor) || amountDeltaMinor === 0) {
    throw new MembershipDomainError("INVALID_ADJUSTMENT_AMOUNT", "An adjustment must change the payment balance");
  }
  if ((input.kind === "refund" || input.kind === "reversal") && amountDeltaMinor > 0) {
    throw new MembershipDomainError("INVALID_ADJUSTMENT_DIRECTION", "Refunds and reversals must reduce the payment balance");
  }
  if (currentBalance + amountDeltaMinor < 0) {
    throw new MembershipDomainError("ADJUSTMENT_EXCEEDS_BALANCE", "An adjustment cannot reduce the payment below zero");
  }
  const adjustment: PaymentAdjustment = {
    id: requiredText(input.id, "Adjustment ID"),
    paymentRecordId: payment.id,
    kind: input.kind,
    amountDeltaMinor,
    currency: payment.currency,
    reason: requiredText(input.reason, "Adjustment reason", 1_000),
    reference: requiredText(input.reference ?? "not-applicable", "Adjustment reference"),
    createdAt: assertIsoDateTime(input.createdAt, "Adjustment created at"),
  };
  return Object.freeze([...existing, Object.freeze(adjustment)]);
};
