import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

import { adminSectionPaths } from "../../app/admin/navigation";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("Admin page alignment standards", () => {
  test("loads the shared alignment contract after every Admin module stylesheet", () => {
    const imports = source("../../app/admin/admin.css").trim().split("\n");
    expect(imports.at(-1)).toBe('@import "./styles/admin-alignment.css";');

    const alignment = source("../../app/admin/styles/admin-alignment.css");
    expect(alignment).toContain(".adminWorkspace .adminSettingsForm { align-items: start; }");
    expect(alignment).toContain("box-sizing: border-box");
    expect(alignment).toContain("max-width: 100%");
  });

  test("keeps all real Admin URLs in the shared dashboard and alignment scope", () => {
    const dashboard = source("../../app/admin/components/AdminDashboard.tsx");
    const sections = Object.keys(adminSectionPaths);
    expect(sections).toHaveLength(22);
    sections.forEach((section) => expect(dashboard).toContain(`activeSection === "${section}"`));
    expect(new Set(Object.values(adminSectionPaths)).size).toBe(sections.length);
  });

  test("aligns all three System Sender fields on wide screens and stacks them responsively", () => {
    const panel = source("../../app/admin/components/EmailMessagesPanel.tsx");
    const alignment = source("../../app/admin/styles/admin-alignment.css");
    expect(panel).toContain("emailMessageForm systemSenderForm");
    expect(alignment).toContain("repeat(3, minmax(0, 1fr))");
    expect(alignment).toContain(".emailMessageForm.systemSenderForm { grid-template-columns: 1fr; }");
  });

  test("places the member visibility action in the same control grid as Display and Result", () => {
    const fields = source("../../app/admin/components/MemberPlacementFields.tsx");
    const members = source("../../app/admin/components/MembersPanel.tsx");
    expect(fields).toContain("{action}");
    expect(members).toContain('className="memberPlacementAction"');
    expect(members).toContain('className="memberProfileImageUrl"');
  });

  test("offers Super Admin recovery for deleted members with the same Membership ID", () => {
    const members = source("../../app/admin/components/MembersPanel.tsx");
    expect(members).toContain("Recover ${member.full_name} with the same Membership ID");
    expect(members).toContain("/admin/members/${member.id}/restore");
    expect(members).toContain("previous Admin access will remain disabled");
  });
});
