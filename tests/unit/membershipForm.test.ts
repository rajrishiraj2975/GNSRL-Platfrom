import { describe, expect, test } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  defaultMembershipForm,
  membershipApplicationPathways,
  membershipPathways,
  membershipSectionTabLabel,
  standardizeMembershipFieldLabel,
  standardizeMembershipFormSections,
  type MembershipFormSection,
} from "../../app/data/membershipForm";
import { MembershipApplicationForm } from "../../app/components/MembershipApplicationForm";

describe("membership form standards", () => {
  test.each([
    ["Registration email", "Registration E-mail"],
    ["EMAIL", "E-mail"],
    ["Primary email and backup Email", "Primary E-mail and backup E-mail"],
    ["GNSRL designation", "GNSRL Designation"],
    ["GNSRL DESIGNATION", "GNSRL Designation"],
    ["Emailing preference", "Emailing preference"],
  ])("standardizes %s", (source, expected) => {
    expect(standardizeMembershipFieldLabel(source)).toBe(expected);
  });

  test("standardizes every field without mutating the saved form definition", () => {
    const sections: MembershipFormSection[] = [{
      id: "registration",
      title: "Registration",
      description: "",
      fields: [
        { id: "email", label: "Registration email", type: "email", required: true },
        { id: "designation", label: "GNSRL designation", type: "text", required: false },
      ],
    }];

    const standardized = standardizeMembershipFormSections(sections);

    expect(standardized[0].fields.map((field) => field.label)).toEqual([
      "Registration E-mail",
      "GNSRL Designation",
    ]);
    expect(sections[0].fields.map((field) => field.label)).toEqual([
      "Registration email",
      "GNSRL designation",
    ]);
    expect(standardized).not.toBe(sections);
    expect(standardized[0].fields[0]).not.toBe(sections[0].fields[0]);
  });

  test("keeps the approved membership pathways and application fallback", () => {
    expect(membershipPathways).toEqual([
      "Emerging Research Membership",
      "Expert Contributor Membership",
      "Institutional Research Membership",
    ]);
    expect(membershipApplicationPathways).toEqual([
      ...membershipPathways,
      "Not sure yet",
    ]);
  });

  test("uses the same compact section labels in Admin and on the public form", () => {
    expect(defaultMembershipForm.sections.map((section) => membershipSectionTabLabel(section.title))).toEqual([
      "Basics",
      "Qualifications",
      "Background",
      "Membership",
      "Why GNSRL",
      "Conduct",
      "Expectations",
      "Documents",
      "Final",
    ]);
    expect(membershipSectionTabLabel("Custom section")).toBe("Custom section");
  });

  test("ships globally visible default labels in their standardized form", () => {
    const labels = defaultMembershipForm.sections.flatMap((section) => (
      section.fields.map((field) => field.label)
    ));

    expect(labels).toContain("E-mail Address");
    expect(labels).not.toContain("Registration email");
    expect(labels.every((label) => !/\bemail\b/i.test(label))).toBe(true);
  });

  test("uses unique stable identifiers for sections and fields", () => {
    const sectionIds = defaultMembershipForm.sections.map((section) => section.id);
    const fieldIds = defaultMembershipForm.sections.flatMap((section) => (
      section.fields.map((field) => field.id)
    ));

    expect(new Set(sectionIds).size).toBe(sectionIds.length);
    expect(new Set(fieldIds).size).toBe(fieldIds.length);
  });

  test("lets the controlled section validator handle final submission", () => {
    const markup = renderToStaticMarkup(createElement(MembershipApplicationForm));
    expect(markup).toMatch(/<form[^>]*noValidate/);
  });
});
