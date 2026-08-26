import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";

import { canManageAdminContentPlacement, canOpenAdminSection } from "../../app/admin/navigation";

describe("Admin placement navigation permissions", () => {
  test("uses manage-placement permission independently from approval", () => {
    expect(canManageAdminContentPlacement("publications", ["content.library.approve"], false)).toBe(false);
    expect(canManageAdminContentPlacement("publications", ["content.library.manage_placement"], false)).toBe(true);
    expect(canManageAdminContentPlacement("insights", ["content.insight.approve"], false)).toBe(false);
    expect(canManageAdminContentPlacement("insights", ["content.insight.manage_placement"], false)).toBe(true);
  });

  test("keeps placement available to Super Admins", () => {
    expect(canManageAdminContentPlacement("publications", [], true)).toBe(true);
    expect(canManageAdminContentPlacement("insights", [], true)).toBe(true);
  });

  test("opens combined account approvals for either stable review permission", () => {
    expect(canOpenAdminSection("passwordResets", ["access.account_change.review"], false)).toBe(true);
    expect(canOpenAdminSection("passwordResets", ["access.password_reset.review"], false)).toBe(true);
    expect(canOpenAdminSection("passwordResets", ["membership.application.review"], false)).toBe(false);
  });

  test("does not reuse application permissions for Membership setup pages", () => {
    expect(canOpenAdminSection("membershipForm", ["membership.application.view"], false)).toBe(false);
    expect(canOpenAdminSection("membershipForm", ["membership.form.manage"], false)).toBe(true);
    expect(canOpenAdminSection("membershipId", ["membership.application.view"], false)).toBe(false);
    expect(canOpenAdminSection("membershipId", ["membership.id.configure"], false)).toBe(true);
  });

  test("loads Admin styles from the shared layout for every real Admin URL", () => {
    const layout = readFileSync(new URL("../../app/admin/layout.tsx", import.meta.url), "utf8");
    const rootPage = readFileSync(new URL("../../app/admin/page.tsx", import.meta.url), "utf8");
    const sectionPage = readFileSync(new URL("../../app/admin/[...section]/page.tsx", import.meta.url), "utf8");

    expect(layout).toContain('import "./admin.css"');
    expect(rootPage).not.toContain("admin.css");
    expect(sectionPage).not.toContain("admin.css");
  });
});
