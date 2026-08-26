import { describe, expect, test } from "vitest";
import {
  appendPaymentAdjustment,
  assertMemberCanRenew,
  calculateRenewalPeriod,
  cancelRenewal,
  completeRenewal,
  createDueRenewalCase,
  paymentBalanceMinor,
  recordRenewalPayment,
  reopenCancelledRenewal,
  startRenewal,
  validatePaymentRecord,
} from "../../backend/vercel/modules/membership/renewalDomain";

const at = "2026-08-26T08:00:00.000Z";
const dueCase = () => createDueRenewalCase({
  id: "renewal-1",
  memberId: 7,
  sourceTermId: "term-1",
  sourceTermEndDate: "2026-09-30",
  createdAt: at,
});
const paidInput = {
  id: "payment-1",
  status: "paid" as const,
  amountMinor: 15_000,
  currency: "inr",
  paymentMethod: "Bank transfer",
  paymentDate: "2026-08-26",
  transactionReference: "TXN-100",
  receiptNumber: "REC-100",
  recordedAt: at,
};

describe("membership renewal state machine", () => {
  test("moves Due Soon through Awaiting Payment, Ready and Completed", () => {
    const awaiting = startRenewal(dueCase(), {
      tenureMonths: 12,
      proposedEffectiveDate: "2026-10-01",
      changedAt: at,
    });
    const recorded = recordRenewalPayment(awaiting, paidInput);
    const completed = completeRenewal(recorded.renewalCase, {
      completedOn: "2026-08-26",
      completedAt: at,
    });

    expect(awaiting.status).toBe("awaiting_payment");
    expect(recorded.renewalCase.status).toBe("ready");
    expect(recorded.payment.currency).toBe("INR");
    expect(completed).toMatchObject({
      status: "completed",
      renewedStartDate: "2026-10-01",
      renewedEndDate: "2027-09-30",
    });
  });

  test("a pending payment keeps the case Awaiting Payment", () => {
    const awaiting = startRenewal(dueCase(), {
      tenureMonths: 12,
      proposedEffectiveDate: "2026-10-01",
      changedAt: at,
    });
    const result = recordRenewalPayment(awaiting, {
      id: "payment-pending",
      status: "pending",
      recordedAt: at,
    });
    expect(result.renewalCase.status).toBe("awaiting_payment");
  });

  test("does not permit duplicate completion", () => {
    const awaiting = startRenewal(dueCase(), {
      tenureMonths: 12,
      proposedEffectiveDate: "2026-10-01",
      changedAt: at,
    });
    const ready = recordRenewalPayment(awaiting, paidInput).renewalCase;
    const completed = completeRenewal(ready, { completedOn: "2026-08-26", completedAt: at });
    expect(() => completeRenewal(completed, { completedOn: "2026-08-26", completedAt: at }))
      .toThrowError(/not allowed/);
  });

  test("reopening creates a new version without changing cancelled evidence", () => {
    const cancelled = cancelRenewal(dueCase(), { reason: "Member asked to defer", cancelledAt: at });
    const reopened = reopenCancelledRenewal(cancelled, {
      id: "renewal-2",
      tenureMonths: 6,
      proposedEffectiveDate: "2026-10-01",
      createdAt: at,
    });

    expect(cancelled).toMatchObject({ id: "renewal-1", version: 1, status: "cancelled" });
    expect(reopened).toMatchObject({
      id: "renewal-2",
      version: 2,
      previousCaseId: "renewal-1",
      status: "awaiting_payment",
    });
  });

  test.each(["deactivated", "deleted"] as const)("blocks %s members until prerequisites pass", (status) => {
    expect(() => assertMemberCanRenew(status)).toThrowError(status === "deleted" ? /restored/ : /reactivated/);
  });
});

describe("renewal date policy", () => {
  test("pre-expiry completion starts the next term after the current end date", () => {
    expect(calculateRenewalPeriod({
      currentEndDate: "2026-09-30",
      completedOn: "2026-09-10",
      proposedEffectiveDate: "2026-09-10",
      tenureMonths: 12,
    })).toEqual({ startDate: "2026-10-01", endDate: "2027-09-30", tenureMonths: 12 });
  });

  test("post-expiry completion starts on the effective date without filling the gap", () => {
    expect(calculateRenewalPeriod({
      currentEndDate: "2026-09-30",
      completedOn: "2026-10-12",
      proposedEffectiveDate: "2026-10-12",
      tenureMonths: 12,
    })).toEqual({ startDate: "2026-10-12", endDate: "2027-10-11", tenureMonths: 12 });
  });

  test("rejects an attempt to backdate an expired renewal", () => {
    expect(() => calculateRenewalPeriod({
      currentEndDate: "2026-09-30",
      completedOn: "2026-10-12",
      proposedEffectiveDate: "2026-09-28",
      tenureMonths: 12,
    })).toThrowError(/cannot be renewed into the expired gap/);
  });
});

describe("payment validation and append-only adjustments", () => {
  test("requires all paid-payment evidence and minor-unit precision", () => {
    expect(() => validatePaymentRecord({ ...paidInput, transactionReference: "" }))
      .toThrowError(/Transaction reference is required/);
    expect(() => validatePaymentRecord({ ...paidInput, amountMinor: 12.5 }))
      .toThrowError(/minor-unit integer/);
  });

  test("requires a reason when payment is waived", () => {
    expect(() => validatePaymentRecord({
      id: "waiver-1",
      status: "waived",
      waiverReason: " ",
      recordedAt: at,
    })).toThrowError(/Waiver reason is required/);
  });

  test("rejects a reused transaction reference", () => {
    const awaiting = startRenewal(dueCase(), {
      tenureMonths: 12,
      proposedEffectiveDate: "2026-10-01",
      changedAt: at,
    });
    expect(() => recordRenewalPayment(awaiting, paidInput, new Set(["txn-100"])))
      .toThrowError(/already attached/);
  });

  test("appends corrections and refunds without mutating the original", () => {
    const payment = validatePaymentRecord(paidInput);
    const corrected = appendPaymentAdjustment(payment, [], {
      id: "adjustment-1",
      kind: "correction",
      amountDeltaMinor: 500,
      reason: "Bank receipt confirmed an additional amount",
      reference: "COR-1",
      createdAt: at,
    });
    const refunded = appendPaymentAdjustment(payment, corrected, {
      id: "adjustment-2",
      kind: "refund",
      amountDeltaMinor: -1_000,
      reason: "Partial refund approved",
      reference: "REF-1",
      createdAt: at,
    });

    expect(payment.amountMinor).toBe(15_000);
    expect(corrected).toHaveLength(1);
    expect(refunded).toHaveLength(2);
    expect(paymentBalanceMinor(payment, refunded)).toBe(14_500);
  });

  test("a reversal is appended for the remaining balance", () => {
    const payment = validatePaymentRecord(paidInput);
    const adjustments = appendPaymentAdjustment(payment, [], {
      id: "adjustment-1",
      kind: "reversal",
      reason: "Payment reversed by the bank",
      reference: "REV-1",
      createdAt: at,
    });
    expect(adjustments[0].amountDeltaMinor).toBe(-15_000);
    expect(paymentBalanceMinor(payment, adjustments)).toBe(0);
  });
});
