import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("Admin E-mail test controls", () => {
  test("uses a debounced, single-member recipient search instead of an arbitrary address", () => {
    const api = source("../../app/admin/api.ts");
    const selector = source("../../app/admin/components/EmailTestMemberSelector.tsx");

    expect(api).toContain("/admin/email-test-recipients?");
    expect(api).toContain("/admin/email-test-sender");
    expect(api).toContain("member_id: memberId");
    expect(api).not.toContain("JSON.stringify({ recipient");
    expect(selector).toContain("window.setTimeout");
    expect(selector).toContain("}, 300)");
    expect(selector).toContain("Test recipient Member");
    expect(selector).toContain("Membership ID:");
    expect(selector).toContain("Registration E-mail:");
    expect(selector).toContain("onSelect(member)");
    expect(selector).toContain('role="combobox"');
    expect(selector).toContain('aria-autocomplete="list"');
    expect(selector).toContain('role="listbox"');
    expect(selector).toContain('role="option"');
    expect(selector).toContain('event.key === "ArrowDown"');
    expect(selector).toContain('event.key === "ArrowUp"');
    expect(selector).toContain('event.key === "Escape"');
    expect(selector).toContain('event.key === "Enter"');
  });

  test("keeps member selection on Messages and sends one confirmed template test", () => {
    const panel = source("../../app/admin/components/EmailMessagesPanel.tsx");

    expect(panel).toContain('tab === "list"');
    expect(panel).toContain("{canSendTest ?");
    expect(panel).toContain("Message-row Test action");
    expect(panel).toContain("window.confirm");
    expect(panel).toContain("testMember.id");
    expect(panel).toContain('if (result.status !== "accepted")');
    expect(panel).toContain("Accepted by delivery provider from");
    expect(panel).toContain("final delivery can only be confirmed through provider events or recipient receipt");
    expect(panel).not.toContain("Send System Sender Test");
    expect(panel).toContain("Send Test E-mail for");
    expect(panel).toContain("resolved_sender_email");
    expect(panel).toContain("resolved System Sender");
    expect(panel).toContain("result.sender");
    expect(panel).toContain("senderEmailLocked");
    expect(panel).toContain("readOnly={senderEmailLocked}");
    expect(panel).toContain("This follows the active verified Delivery mailbox. Verify a new mailbox under Delivery to replace it everywhere.");
    expect(panel).toContain("onActivated={refreshSender}");
  });

  test("captures both mandatory password-security messages and their locked rule", () => {
    const panel = source("../../app/admin/components/EmailMessagesPanel.tsx");

    expect(panel).toContain("admin_password_reset");
    expect(panel).toContain("Admin Password Reset Link");
    expect(panel).toContain("admin_password_changed");
    expect(panel).toContain("Password Changed Confirmation");
    expect(panel).toContain("Password-security rule");
    expect(panel).toContain("Always active");
    expect(panel).toContain("Always sent automatically");
  });

  test("opens an on-demand Contact route member dialog and exposes backend failures", () => {
    const contact = source("../../app/admin/components/ContactSettingsPanel.tsx");
    const dashboard = source("../../app/admin/components/AdminDashboard.tsx");
    const types = source("../../app/admin/types.ts");

    expect(contact).toContain("<Send />Test E-mail");
    expect(contact).toContain("<dialog");
    expect(contact).toContain('role="dialog"');
    expect(contact).toContain("dialog.showModal()");
    expect(contact).toContain("onCancel=");
    expect(contact).toContain("returnTarget.focus()");
    expect(contact).toContain("Confirm & Send Test");
    expect(contact).toContain('if (result.status !== "accepted")');
    expect(contact).toContain("Accepted by delivery provider from");
    expect(contact).toContain("result.detail");
    expect(contact).toContain("getAdminEmailTestSender");
    expect(contact).toContain("System Sender not configured");
    expect(contact).toContain("result.sender");
    expect(contact).not.toContain("contactTestRecipient");
    expect(types).toContain('"accepted" | "not_configured" | "failed"');
    expect(dashboard).toContain("<ContactSettingsPanel isSuperAdmin=");
    expect(dashboard).toContain("permissions={currentUser?.permissions ?? []}");
  });

  test("exposes semantic E-mail and Contact subtabs with labelled tab panels", () => {
    const messages = source("../../app/admin/components/EmailMessagesPanel.tsx");
    const contact = source("../../app/admin/components/ContactSettingsPanel.tsx");

    expect(messages).toContain('role="tablist"');
    expect(messages).toContain('role="tab"');
    expect(messages).toContain("aria-selected={tab ===");
    expect(messages).toContain('role="tabpanel"');
    expect(contact).toContain('role="tablist"');
    expect(contact).toContain('role="tab"');
    expect(contact).toContain("aria-selected={activeTab ===");
    expect(contact).toContain('role="tabpanel"');
  });

  test("uses the shared readable Admin scale for E-mail and Contact test support text", () => {
    const workspaceStyles = source("../../app/admin/styles/admin-workspace-v2.part-2.css");
    const contactStyles = source("../../app/admin/styles/admin-contact.css");
    const emailStylesStart = workspaceStyles.indexOf(".emailMessageForm");
    const emailStyles = workspaceStyles.slice(
      emailStylesStart,
      workspaceStyles.indexOf(".roleListTable", emailStylesStart),
    );
    const contactTestStyles = contactStyles.slice(
      contactStyles.indexOf(".contactTestDialog"),
      contactStyles.indexOf(".contactSettingBlock"),
    );

    expect(emailStyles).not.toMatch(/font-size:\s*(?:8|9|10)px/);
    expect(emailStyles).toContain("font-size: 11px");
    expect(emailStyles).toContain("font-size: 12px");
    expect(contactTestStyles).not.toMatch(/font-size:\s*(?:8|9|10)px/);
    expect(contactTestStyles).toContain("font-size: 12px");
  });
});
