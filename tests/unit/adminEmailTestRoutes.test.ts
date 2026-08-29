import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authorizePermission: vi.fn(),
  requirePermission: vi.fn(),
  firstRow: vi.fn(),
  rows: vi.fn(),
  siteFirstRow: vi.fn(),
  resolveRecipient: vi.fn(),
  sendTestEmail: vi.fn(),
  executeAuditedMutation: vi.fn(),
}));

const actor = {
  id: 7, username: "admin@example.test", full_name: "E-mail Admin",
  roles: [], permissions: ["notifications.email.test_send"], approval_scopes: [],
  session_id: "session-7", is_super_admin: false, is_master_admin: false,
};
const member = { id: 41, full_name: "Selected Member", membership_id: "GNSRL-0041", email: "member@example.test", status: "active" };

vi.mock("../../backend/vercel/security", () => ({
  authorizePermission: mocks.authorizePermission,
  requirePermission: mocks.requirePermission,
}));
vi.mock("../../backend/vercel/database", () => ({
  execute: vi.fn(),
  firstRow: mocks.firstRow,
  rows: mocks.rows,
  stringValue: (value: unknown) => String(value ?? ""),
}));
vi.mock("../../backend/vercel/siteDatabase", () => ({
  siteFirstRow: mocks.siteFirstRow,
  siteRows: vi.fn(),
}));
vi.mock("../../backend/vercel/emailOutbox", () => ({
  processEmailDeliveries: vi.fn(),
  processEmailOutbox: vi.fn(),
  queueEmailWorkflow: vi.fn(),
}));
vi.mock("../../backend/vercel/emailTestService", () => ({
  formatSystemSender: (_name: unknown, email: unknown) => String(email ?? ""),
  renderTestTemplate: (source: string, recipient: { full_name: string }) => source.replaceAll("{full_name}", recipient.full_name),
  resolveEmailTestRecipient: mocks.resolveRecipient,
  sendTestEmail: mocks.sendTestEmail,
}));
vi.mock("../../backend/vercel/transactionalEvents", () => ({
  executeAuditedMutation: mocks.executeAuditedMutation,
}));
vi.mock("../../backend/vercel/serializers", () => ({
  contactEnquiryView: (value: unknown) => value,
  contactView: (value: unknown) => value,
  legalView: (value: unknown) => value,
  partnershipSettingsView: (value: unknown) => value,
  socialView: (value: unknown) => value,
}));

import { handleAdminEmailRoutes } from "../../backend/vercel/adminEmailRoutes";
import { handleAdminSettingsRoutes } from "../../backend/vercel/adminSettingsRoutes";

const post = (path: string, body: Record<string, unknown>) => new Request(`https://example.test/api/${path}`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer test" },
  body: JSON.stringify(body),
});
const put = (path: string, body: Record<string, unknown>) => new Request(`https://example.test/api/${path}`, {
  method: "PUT",
  headers: { "Content-Type": "application/json", Authorization: "Bearer test" },
  body: JSON.stringify(body),
});

describe("Admin test E-mail route contracts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authorizePermission.mockResolvedValue(actor);
    mocks.requirePermission.mockImplementation((user) => user);
    mocks.resolveRecipient.mockResolvedValue(member);
    mocks.sendTestEmail.mockImplementation(async (input) => ({
      status: "accepted", sender: input.sender, recipient: input.recipient.email, recipient_member: input.recipient,
      request_id: "request-id-123", context: input.context,
    }));
  });

  test("lets delegated test senders read the resolved System Sender without configure permission", async () => {
    mocks.firstRow.mockResolvedValueOnce({ sender_name: "GNSRL", sender_email: "system@example.test" });

    const response = await handleAdminEmailRoutes(
      new Request("https://example.test/api/admin/email-test-sender"),
      "admin/email-test-sender",
    );

    expect(mocks.authorizePermission).toHaveBeenCalledWith(expect.any(Request), "notifications.email.test_send");
    expect(mocks.requirePermission).not.toHaveBeenCalled();
    expect(await response?.json()).toEqual({
      sender_name: "GNSRL",
      sender_email: "system@example.test",
      formatted_sender: "system@example.test",
    });
  });

  test("searches active Member recipients by name, Membership ID or Registration E-mail", async () => {
    mocks.rows.mockResolvedValueOnce([
      member,
      { id: 42, full_name: "Invalid", membership_id: "GNSRL-0042", email: "invalid" },
    ]);
    const response = await handleAdminEmailRoutes(
      new Request("https://example.test/api/admin/email-test-recipients?q=selected&limit=20"),
      "admin/email-test-recipients",
    );

    expect(mocks.authorizePermission).toHaveBeenCalledWith(expect.any(Request), "notifications.email.test_send");
    expect(mocks.rows).toHaveBeenCalledWith(expect.stringContaining("is_deleted = 0 AND is_active = 1"), expect.any(Array));
    expect(await response?.json()).toEqual({ items: [member], limit: 20, offset: 0, has_more: false });
  });

  test("tests a fixed template only against the server-resolved selected Member", async () => {
    mocks.firstRow.mockResolvedValueOnce({
      id: 9, message_type: "admin_password_reset", subject: "Reset for {full_name}",
      content: "Open {password_reset_url}", sender_email: "", system_sender: "mail@example.test",
      system_sender_name: "GNSRL", system_reply_to: "support@example.test",
    });
    const response = await handleAdminEmailRoutes(post("admin/email-messages/9/test", {
      member_id: 41, request_id: "request-id-123", recipient: "ignored@example.test",
    }), "admin/email-messages/9/test");

    expect(mocks.resolveRecipient).toHaveBeenCalledWith(41);
    expect(mocks.sendTestEmail).toHaveBeenCalledWith(expect.objectContaining({
      recipient: member,
      subject: "Test mail: Reset for Selected Member",
      content: "Open {password_reset_url}",
      context: { kind: "message_template", key: "9", label: "Admin Password Reset" },
    }));
    expect(await response?.json()).toMatchObject({ status: "accepted", recipient_member: member });
  });

  test("returns the resolved System Sender to delegated Message viewers without sender-control authority", async () => {
    mocks.rows.mockResolvedValueOnce([{
      id: 9, message_type: "admin_password_reset", name: "Admin Password Reset",
      subject: "Reset", content: "Open the link", sender_email: "legacy@example.test",
      resolved_sender_email: "system@example.test", delay_minutes: 0,
      renewal_notice_days: 30, renewal_frequency_days: 3, is_active: 1,
      send_automatically: 1, created_at: "", updated_at: "",
    }]);

    const response = await handleAdminEmailRoutes(
      new Request("https://example.test/api/admin/email-messages"),
      "admin/email-messages",
    );

    expect(mocks.authorizePermission).toHaveBeenCalledWith(expect.any(Request), "notifications.email.view");
    expect(mocks.rows).toHaveBeenCalledWith(expect.stringContaining("resolved_sender_email"), expect.any(Array));
    expect(await response?.json()).toEqual([expect.objectContaining({
      sender_email: "legacy@example.test",
      resolved_sender_email: "system@example.test",
    })]);
    expect(mocks.requirePermission).not.toHaveBeenCalled();
  });

  test("requires sender control for a System Sender test", async () => {
    mocks.firstRow.mockResolvedValueOnce({ sender_name: "GNSRL", sender_email: "mail@example.test", reply_to_email: "support@example.test" });
    await handleAdminEmailRoutes(post("admin/email-settings/test", {
      member_id: 41, request_id: "request-id-123",
    }), "admin/email-settings/test");

    expect(mocks.authorizePermission).toHaveBeenCalledWith(expect.any(Request), "notifications.email.test_send");
    expect(mocks.requirePermission).toHaveBeenCalledWith(actor, "notifications.sender.configure");
    expect(mocks.sendTestEmail).toHaveBeenCalledWith(expect.objectContaining({ recipient: member }));
  });

  test("marks a saved System Sender E-mail as locked", async () => {
    mocks.firstRow.mockResolvedValueOnce({
      sender_name: "GNSRL",
      sender_email: "mail@example.test",
      reply_to_email: "support@example.test",
      updated_at: "2026-08-29 12:00:00",
    });

    const response = await handleAdminEmailRoutes(
      new Request("https://example.test/api/admin/email-settings"),
      "admin/email-settings",
    );

    expect(await response?.json()).toMatchObject({
      sender_email: "mail@example.test",
      sender_email_locked: true,
    });
  });

  test("does not allow a locked System Sender E-mail to be replaced", async () => {
    mocks.firstRow.mockResolvedValueOnce({ sender_email: "mail@example.test" });

    await expect(handleAdminEmailRoutes(put("admin/email-settings", {
      sender_name: "GNSRL",
      sender_email: "replacement@example.test",
      reply_to_email: "support@example.test",
    }), "admin/email-settings")).rejects.toMatchObject({ status: 409 });

    expect(mocks.executeAuditedMutation).not.toHaveBeenCalled();
  });

  test("allows the name and reply-to to change while preserving the locked Sender E-mail", async () => {
    mocks.firstRow.mockResolvedValueOnce({ sender_email: "mail@example.test" });

    const response = await handleAdminEmailRoutes(put("admin/email-settings", {
      sender_name: "GNSRL Administration",
      sender_email: "mail@example.test",
      reply_to_email: "support@example.test",
    }), "admin/email-settings");

    expect(mocks.executeAuditedMutation).toHaveBeenCalledWith(expect.objectContaining({
      statements: [expect.objectContaining({
        args: ["GNSRL Administration", "mail@example.test", "support@example.test", actor.id],
      })],
    }));
    expect(await response?.json()).toMatchObject({
      sender_name: "GNSRL Administration",
      sender_email: "mail@example.test",
      sender_email_locked: true,
      reply_to_email: "support@example.test",
    });
  });

  test("tests a saved Contact route with the same selected-Member contract", async () => {
    mocks.siteFirstRow.mockResolvedValueOnce({
      email: "general@example.test", partnership_email: "partners@example.test", membership_email: "members@example.test",
    });
    mocks.firstRow.mockResolvedValueOnce({ sender_name: "GNSRL", sender_email: "mail@example.test", reply_to_email: "support@example.test" });
    const response = await handleAdminSettingsRoutes(post("admin/contact/test-email", {
      route: "membership", member_id: 41, request_id: "request-id-123",
    }), "admin/contact/test-email");

    expect(mocks.authorizePermission).toHaveBeenCalledWith(expect.any(Request), "contact.details.edit");
    expect(mocks.requirePermission).toHaveBeenCalledWith(actor, "notifications.email.test_send");
    expect(mocks.sendTestEmail).toHaveBeenCalledWith(expect.objectContaining({
      recipient: member,
      replyTo: "members@example.test",
      context: { kind: "contact_route", key: "membership", label: "Membership Enquiries route" },
    }));
    expect(await response?.json()).toMatchObject({ recipient_member: member });
  });
});
