import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const panel = readFileSync(new URL("../../app/admin/components/SuperAdminPanel.tsx", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../../app/admin/components/AdminDashboard.tsx", import.meta.url), "utf8");

describe("Super Admin account controls", () => {
  test("presents the two login aliases as one mutually exclusive communication E-mail choice", () => {
    expect(panel).toContain('name="communication_email"');
    expect(panel).toContain('type="radio"');
    expect(panel).toContain("Both verified addresses remain valid for login and use the same SA password");
    expect(panel).toContain('new_email: selectedCommunicationEmail');
    expect(panel).toContain('retain_previous_as_secondary: true');
  });

  test("identifies the signed-in SA account and provides timed password visibility controls", () => {
    expect(panel).toContain("One SA account has one password");
    expect(panel).toContain("<EyeOff /> : <Eye />");
    expect(panel).toContain("Math.max(1, passwordRevealSeconds) * 1000");
    expect(dashboard).toContain("passwordRevealSeconds={settings.password_reveal_seconds}");
  });
});
