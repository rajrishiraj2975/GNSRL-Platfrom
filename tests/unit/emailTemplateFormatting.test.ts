import { describe, expect, test } from "vitest";
import {
  emailDateOnly,
  isEmailDateVariable,
  normalizeEmailTemplateValues,
} from "../../backend/vercel/emailTemplateFormatting";

describe("outgoing E-mail date formatting", () => {
  test("removes time from every supported business-date variable", () => {
    expect(normalizeEmailTemplateValues({
      membership_start_date: "2026-08-29T09:15:20.000Z",
      membership_end_date: "2027-08-29 15:19:11",
      setup_link_expiry: "2026-08-30T09:15:20.000Z",
      access_effective_at: "2026-08-29T10:30:00.000Z",
      password_changed_at: "2026-08-29T11:45:00.000Z",
      deleted_at: "2026-08-29T12:00:00.000Z",
      payment_date: "2026-08-29T13:00:00.000Z",
      renewed_on: "2026-08-29T14:00:00.000Z",
    })).toEqual({
      membership_start_date: "2026-08-29",
      membership_end_date: "2027-08-29",
      setup_link_expiry: "2026-08-30",
      access_effective_at: "2026-08-29",
      password_changed_at: "2026-08-29",
      deleted_at: "2026-08-29",
      payment_date: "2026-08-29",
      renewed_on: "2026-08-29",
    });
  });

  test("preserves durations and non-date values", () => {
    expect(normalizeEmailTemplateValues({
      link_expiry: "60 minutes",
      role_names: "Editor",
      session_status: "All sessions ended",
    })).toEqual({
      link_expiry: "60 minutes",
      role_names: "Editor",
      session_status: "All sessions ended",
    });
    expect(emailDateOnly("not a date")).toBe("not a date");
    expect(isEmailDateVariable("access_effective_at")).toBe(true);
    expect(isEmailDateVariable("role_names")).toBe(false);
  });
});
