import { beforeEach, describe, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";

const mocks = vi.hoisted(() => ({
  authorizePermission: vi.fn(),
  authorizeAnyPermission: vi.fn(),
  execute: vi.fn(),
  firstRow: vi.fn(),
  rows: vi.fn(),
  siteFirstRow: vi.fn(),
  siteRows: vi.fn(),
}));

const identity = {
  id: 7, username: "admin@example.test", full_name: "Permission Admin",
  roles: [], permissions: [], approval_scopes: [], session_id: "session-7",
  is_super_admin: false, is_master_admin: false,
};

vi.mock("../../backend/vercel/security", () => ({
  authorizePermission: mocks.authorizePermission,
  authorizeAnyPermission: mocks.authorizeAnyPermission,
  requirePermission: vi.fn((user) => user),
}));
vi.mock("../../backend/vercel/database", () => ({
  booleanFromDb: (value: unknown) => Boolean(Number(value ?? 0)),
  execute: mocks.execute, executeBatch: vi.fn(), firstRow: mocks.firstRow, rows: mocks.rows,
  numberValue: (value: unknown) => Number(value ?? 0),
  stringValue: (value: unknown) => String(value ?? ""),
}));
vi.mock("../../backend/vercel/siteDatabase", () => ({
  siteExecute: vi.fn(), siteFirstRow: mocks.siteFirstRow, siteRows: mocks.siteRows,
}));
vi.mock("../../backend/vercel/serializers", () => ({
  contactView: (value: unknown) => value,
  contactEnquiryView: (value: unknown) => value,
  contentView: (value: unknown) => value,
  legalView: (value: unknown) => value,
  memberView: (value: unknown) => value,
  membershipFormView: (value: unknown) => value,
  membershipIdView: (value: unknown) => value,
  membershipRequestView: (value: unknown) => value,
  partnershipSettingsView: (value: unknown) => value,
  publicationCategoryView: (value: unknown) => value,
  roleView: (value: unknown) => value,
  socialView: (value: unknown) => value,
  userView: (value: unknown) => value,
}));
vi.mock("../../backend/vercel/memberPositions", () => ({
  clearMemberVisibility: vi.fn(), reorderMemberList: vi.fn(), setMemberVisibility: vi.fn(),
}));
vi.mock("../../backend/vercel/modules/membership/membershipLifecycleService", () => ({
  approveMembershipApplication: vi.fn(), changeMemberActivation: vi.fn(), recoverDeletedMember: vi.fn(), rejectMembershipApplication: vi.fn(),
}));
vi.mock("../../backend/vercel/modules/adminAccess/adminOnboardingService", () => ({ assignAdminRolesWithOnboarding: vi.fn() }));
vi.mock("../../backend/vercel/transactionalEvents", () => ({ executeAuditedMutation: vi.fn() }));
vi.mock("../../backend/vercel/emailOutbox", () => ({
  processEmailDeliveries: vi.fn(), processEmailOutbox: vi.fn(), queueEmailWorkflow: vi.fn(),
}));

import { handleAdminContentUploadRoutes } from "../../backend/vercel/adminContentUploadRoutes";
import { handleAdminContentRoutes } from "../../backend/vercel/adminContentRoutes";
import { handleAdminEmailRoutes } from "../../backend/vercel/adminEmailRoutes";
import { handleAdminMembershipRoutes } from "../../backend/vercel/adminMembershipRoutes";
import { handleAdminSettingsRoutes } from "../../backend/vercel/adminSettingsRoutes";
import { handleAdminUserRoutes } from "../../backend/vercel/adminUserRoutes";
import { handleAdminInsightNewsRoutes } from "../../backend/vercel/adminInsightNewsRoutes";

const get = (path: string) => new Request(`http://localhost/api/${path}`);

describe("legacy Admin API stable permission contracts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authorizePermission.mockResolvedValue(identity);
    mocks.authorizeAnyPermission.mockResolvedValue(identity);
    mocks.execute.mockResolvedValue({ lastInsertRowid: 1 });
    mocks.firstRow.mockResolvedValue({ id: 1 });
    mocks.rows.mockResolvedValue([]);
    mocks.siteFirstRow.mockResolvedValue({ id: 1, sections_json: "[]" });
    mocks.siteRows.mockResolvedValue([]);
  });

  test("Membership Form and Member ID setup use dedicated configuration codes", async () => {
    await handleAdminMembershipRoutes(get("admin/membership-form"), "admin/membership-form");
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "membership.form.manage");

    await handleAdminMembershipRoutes(get("admin/membership-id"), "admin/membership-id");
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "membership.id.configure");
  });

  test("application and member surfaces use their business permission domains", async () => {
    await handleAdminMembershipRoutes(get("admin/membership-requests"), "admin/membership-requests");
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "membership.application.view");

    await handleAdminMembershipRoutes(get("admin/members"), "admin/members");
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "membership.member.edit");
  });

  test("Settings and E-mail reads require their page authority", async () => {
    await handleAdminSettingsRoutes(get("admin/contact"), "admin/contact");
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "contact.details.edit");

    await handleAdminEmailRoutes(get("admin/email-messages"), "admin/email-messages");
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "notifications.email.view");
  });

  test("news sources are readable with Insights access but mutable only with source authority", async () => {
    await handleAdminInsightNewsRoutes(get("admin/insight-news-sources"), "admin/insight-news-sources");
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "content.insight.view");

    mocks.firstRow.mockResolvedValueOnce(undefined).mockResolvedValueOnce({
      id: 1, name: "Research Wire", feed_url: "https://example.test/feed.xml", website_url: "https://example.test", category: "Research", is_active: 1, fetch_interval_minutes: 240,
    });
    await handleAdminInsightNewsRoutes(new Request("http://localhost/api/admin/insight-news-sources", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        name: "Research Wire", feed_url: "https://example.test/feed.xml", website_url: "https://example.test", category: "Research", fetch_interval_minutes: 240, is_active: true,
      }),
    }), "admin/insight-news-sources");
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "content.insight.manage_sources");
  });

  test("media uploads require an applicable create/edit permission", async () => {
    const form = new FormData();
    await expect(handleAdminContentUploadRoutes(new Request("http://localhost/api/admin/document-uploads", {
      method: "POST", body: form,
    }), "admin/document-uploads")).rejects.toMatchObject({ status: 422 });
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "content.library.create_edit");

    const programForm = new FormData();
    programForm.append("kind", "program");
    await expect(handleAdminContentUploadRoutes(new Request("http://localhost/api/admin/document-uploads", {
      method: "POST", body: programForm,
    }), "admin/document-uploads")).rejects.toMatchObject({ status: 422 });
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "content.program.create_edit");

    const insightForm = new FormData();
    insightForm.append("kind", "insight");
    await expect(handleAdminContentUploadRoutes(new Request("http://localhost/api/admin/document-uploads", {
      method: "POST", body: insightForm,
    }), "admin/document-uploads")).rejects.toMatchObject({ status: 422 });
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "content.insight.create_edit");
  });

  test("Library category and all-content reads cannot bypass view permissions", async () => {
    await handleAdminContentRoutes(get("admin/library-author-members?q=research"), "admin/library-author-members");
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "content.library.create_edit");

    await handleAdminContentRoutes(get("admin/publication-categories"), "admin/publication-categories");
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "content.library.view");

    await handleAdminContentRoutes(new Request("http://localhost/api/admin/publication-categories", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Research Paper" }),
    }), "admin/publication-categories");
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "content.library.create_edit");

    await handleAdminContentRoutes(new Request("http://localhost/api/admin/publication-categories/1?confirm=true", {
      method: "DELETE",
    }), "admin/publication-categories/1");
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "content.library.delete_restore");

    mocks.authorizeAnyPermission.mockResolvedValueOnce({ ...identity, permissions: ["content.library.view"] });
    await handleAdminContentRoutes(get("admin/content"), "admin/content");
    expect(mocks.authorizeAnyPermission).toHaveBeenLastCalledWith(expect.any(Request), [
      "content.program.view", "content.library.view", "content.insight.view",
    ]);
    expect(mocks.rows).toHaveBeenLastCalledWith(
      expect.stringContaining("content_entries.kind IN (?)"),
      ["publication"],
    );
  });

  test("user and role listings use protected stable Access codes", async () => {
    await handleAdminUserRoutes(get("admin/users"), "admin/users");
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "access.role.assign");

    await handleAdminUserRoutes(get("admin/roles"), "admin/roles");
    expect(mocks.authorizePermission).toHaveBeenLastCalledWith(expect.any(Request), "access.role.manage");
  });

  test("content placement and renewals delegate to the shared permission guard", () => {
    const sources = [
      "adminContentRouteSupport.ts",
      "adminContentPlacementRoutes.ts",
      "adminRenewalRoutes.ts",
    ].map((file) => readFileSync(new URL(`../../backend/vercel/${file}`, import.meta.url), "utf8"));
    for (const source of sources) {
      expect(source).toContain("requirePermission");
      expect(source).not.toContain("is_master_admin");
    }
  });
});
