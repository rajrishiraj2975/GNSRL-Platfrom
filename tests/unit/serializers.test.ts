import type { Row } from "@libsql/client/web";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../../backend/vercel/database", () => ({
  booleanFromDb: (value: unknown) => Boolean(Number(value ?? 0)),
  numberValue: (value: unknown) => Number(value ?? 0),
  rows: vi.fn(),
  stringValue: (value: unknown) => String(value ?? ""),
}));

import {
  contentView,
  memberView,
  membershipFormView,
  partnershipSettingsView,
  publicContentView,
} from "../../backend/vercel/serializers";

const row = (value: Record<string, unknown>) => value as Row;

describe("API serializers", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-26T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("normalizes content defaults and JSON collections", () => {
    expect(contentView(row({
      id: 7,
      kind: "insight",
      slug: "responsible-ai",
      header: "Responsible AI",
      is_featured: 1,
      is_published: 0,
      domains_json: JSON.stringify(["Neuro Rights", 42]),
      keywords_json: "not-json",
    }))).toMatchObject({
      id: 7,
      kind: "insight",
      slug: "responsible-ai",
      header: "Responsible AI",
      is_featured: true,
      is_published: false,
      workflow_status: "live",
      is_searchable: true,
      domains: ["Neuro Rights", "42"],
      keywords: [],
      category_id: null,
      publication_mode: "hosted",
      preparation_status: "uploaded",
    });
  });

  test("keeps ordered Library authors paired with their affiliations", () => {
    const authors = [
      { id: "member-4", source: "member", member_id: 4, name: "Dr Member", affiliation: "GNSRL" },
      { id: "external-1", source: "external", member_id: null, name: "Prof External", affiliation: "Example University" },
    ];
    expect(contentView(row({ id: 8, kind: "publication", authors_json: JSON.stringify(authors) })))
      .toMatchObject({ publication_authors: authors });
  });

  test("exposes only the PDF download route to public content callers", () => {
    const view = publicContentView(row({
      id: 9, kind: "publication", slug: "safe-library-record",
      document_url: "/uploads/original-manuscript.docx",
    }));

    expect(view).toMatchObject({
      download_url: "/api/public/download/publication/safe-library-record.pdf",
    });
    expect(view).not.toHaveProperty("document_url");
    expect(JSON.stringify(view)).not.toMatch(/\.docx?\b/i);
  });

  test("standardizes labels loaded from the saved membership form", () => {
    const view = membershipFormView(row({
      title: "Apply",
      introduction: "Introduction",
      confirmation: "Done",
      submit_label: "Send",
      is_open: 1,
      sections_json: JSON.stringify([{
        id: "details",
        title: "Details",
        description: "",
        fields: [
          { id: "email", label: "Registration email", type: "email", required: true },
          { id: "role", label: "GNSRL designation", type: "text", required: false },
        ],
      }]),
    }));

    expect(view.sections[0].fields.map((field) => field.label)).toEqual([
      "Registration E-mail",
      "GNSRL Designation",
    ]);
  });

  test("returns only complete visible partners to public callers", () => {
    const value = row({
      is_visible: 1,
      partners_json: JSON.stringify([
        { id: "one", name: "Visible", logoUrl: "/one.svg", websiteUrl: "https://one.test", isVisible: true },
        { id: "two", name: "Hidden", logoUrl: "/two.svg", websiteUrl: "https://two.test", isVisible: false },
        { id: "three", name: "Missing logo", logoUrl: "", websiteUrl: "https://three.test", isVisible: true },
      ]),
      categories_json: JSON.stringify(["University", "Research"]),
    });

    expect(partnershipSettingsView(value, true)).toMatchObject({
      isVisible: true,
      categories: ["University", "Research"],
      partners: [{ id: "one", name: "Visible", logoUrl: "/one.svg" }],
    });
    expect(partnershipSettingsView(value, false).partners).toHaveLength(3);
  });

  test.each([
    [{ is_deleted: 1, is_active: 0, end_date: "2025-01-01" }, "deleted"],
    [{ is_deleted: 0, is_active: 0, end_date: "2026-08-25" }, "expired"],
    [{ is_deleted: 0, is_active: 0, end_date: "2026-10-01" }, "deactivated"],
    [{ is_deleted: 0, is_active: 1, end_date: "2026-09-25" }, "near_renewal"],
    [{ is_deleted: 0, is_active: 1, end_date: "2026-10-01" }, "active"],
  ])("assigns membership status with the documented precedence", (overrides, expected) => {
    expect(memberView(row({ id: 1, ...overrides })).membership_status).toBe(expected);
  });

  test("gates administrator login by membership state and includes the Super Admin role", () => {
    const active = memberView(row({
      id: 1,
      end_date: "2026-10-01",
      is_active: 1,
      admin_user_id: 12,
      admin_login_active: 1,
      admin_is_super_admin: 1,
      admin_roles_csv: "Content Editor",
      show_on_about: 1,
      show_on_team: 1,
    }));
    const expired = memberView(row({
      id: 2,
      end_date: "2026-08-25",
      is_active: 1,
      admin_user_id: 13,
      admin_login_active: 1,
    }));

    expect(active).toMatchObject({
      public_visibility: "about",
      admin_login_available: true,
      admin_login_active: true,
      admin_roles: ["Super Admin", "Content Editor"],
    });
    expect(expired).toMatchObject({
      membership_status: "expired",
      admin_login_available: true,
      admin_login_active: false,
    });
  });
});
