import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("Admin E-mail delivery configuration UI", () => {
  test("defines the provider, security and status contract", () => {
    const types = source("../../app/admin/emailDelivery.ts");

    expect(types).toContain('"resend" | "gmail" | "google_workspace" | "microsoft365" | "outlook" | "custom_smtp"');
    expect(types).toContain('"starttls" | "tls"');
    expect(types).toContain('"not_configured" | "configured" | "verified" | "failed"');
    expect(types).toContain("credential_configured: boolean");
    expect(types).toContain("last_verified_at: string | null");
    expect(types).toContain("last_error: string");
    expect(types).toContain("detail?: string");
    expect(types).toContain("has_active_configuration: boolean");
    expect(types).toContain("active_provider: EmailDeliveryProvider | null");
  });

  test("uses the dedicated read, save and connection-verification endpoints", () => {
    const api = source("../../app/admin/api.ts");

    expect(api).toContain('getAdminResource<EmailDeliverySetting>("/admin/email-delivery-settings"');
    expect(api).toContain('request<EmailDeliverySetting>("/admin/email-delivery-settings", {');
    expect(api).toContain('request<EmailDeliverySetting>("/admin/email-delivery-settings/verify", {');
    expect(api).toContain('method: "PUT"');
    expect(api).toContain('method: "POST"');
  });

  test("exposes all approved provider presets and prerequisite guidance", () => {
    const delivery = source("../../app/admin/emailDelivery.ts");

    expect(delivery).toContain('smtpHost: "smtp.gmail.com"');
    expect(delivery).toContain('smtpHost: "smtp.office365.com"');
    expect(delivery).toContain('smtpHost: "smtp-mail.outlook.com"');
    expect(delivery).toContain("2-Step Verification and an App Password");
    expect(delivery).toContain("SMTP AUTH must be enabled");
    expect(delivery).toContain("disabled by default after December 2026");
    expect(delivery).toContain("Resend with a verified GNSRL-owned domain or Microsoft OAuth");
    expect(delivery).toContain('credentialLabel: "Microsoft SMTP credential"');
    expect(delivery).toContain("account must allow SMTP authentication");
    expect(delivery).toContain("GNSRL or another custom domain hosted on Google");
    expect(delivery).toContain("GNSRL or another custom domain hosted on Microsoft");
  });

  test("keeps Delivery permission-gated and member selection exclusive to Messages", () => {
    const messages = source("../../app/admin/components/EmailMessagesPanel.tsx");
    const delivery = source("../../app/admin/components/EmailDeliveryPanel.tsx");

    expect(messages).toContain('permissions.includes("notifications.sender.configure")');
    expect(messages).toContain('tab === "delivery" && canConfigureDelivery');
    expect(messages).toContain('tab === "list"');
    expect(messages).toContain("{canSendTest ?");
    expect(delivery).not.toContain("EmailTestMemberSelector");
    expect(delivery).not.toContain("Test recipient");
    expect(delivery).not.toContain("member_id");
  });

  test("protects the stored credential and blocks verification of unsaved settings", () => {
    const panel = source("../../app/admin/components/EmailDeliveryPanel.tsx");
    const styles = source("../../app/admin/styles/admin-email-delivery.css");

    expect(panel).toContain("•••••••• · Credential saved");
    expect(panel).toContain("Blank preserves the saved secret");
    expect(panel).toContain("Credential contents are never displayed");
    expect(panel).toContain("credentialVisible");
    expect(panel).toContain('type={credentialVisible ? "text" : "password"}');
    expect(panel).toContain('aria-label={credentialVisible ? "Hide provider credential" : "Show provider credential"}');
    expect(panel).toContain("aria-pressed={credentialVisible}");
    expect(panel).toContain("credentialVisible ? <EyeOff /> : <Eye />");
    expect(styles).toContain(".emailDeliveryCredentialControl");
    expect(panel).toContain("Save Configuration");
    expect(panel).toContain("Verify Connection");
    expect(panel).toContain("hasUnsavedChanges");
    expect(panel).toContain("Save changes before verification.");
    expect(panel).toContain("Candidate configuration saved");
    expect(panel).toContain("remains the active production provider until this candidate passes verification");
    expect(panel).toContain("Active provider");
    expect(panel).toContain("Saved candidate");
    expect(panel).toContain("existing Active provider continues until verification promotes the candidate");
    expect(panel).toContain("does not prove From-address authorization");
    expect(panel).toContain("Messages test to confirm provider acceptance");
    expect(panel).toContain("final delivery can only be confirmed through provider events or recipient receipt");
    expect(panel).toContain("updated.detail");
  });

  test("loads delivery styles without displacing the final alignment contract", () => {
    const imports = source("../../app/admin/admin.css").trim().split("\n");
    const styles = source("../../app/admin/styles/admin-email-delivery.css");

    expect(imports).toContain('@import "./styles/admin-email-delivery.css";');
    expect(imports.at(-1)).toBe('@import "./styles/admin-alignment.css";');
    expect(styles).toContain("repeat(3, minmax(0, 1fr))");
    expect(styles).toContain("@media (max-width: 800px)");
    expect(styles).toContain("@media (max-width: 560px)");
    expect(styles).not.toMatch(/font-size:\s*[7-9]px/);
    expect(styles).toContain("font-size: 12px");
  });

  test("keeps the member test toolbar within its available mid-width container", () => {
    const styles = source("../../app/admin/styles/admin-workspace-v2.part-2.css");

    expect(styles).toContain("box-sizing: border-box");
    expect(styles).toContain("repeat(auto-fit, minmax(min(100%, 320px), 1fr))");
  });
});
