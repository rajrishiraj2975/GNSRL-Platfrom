import { describe, expect, test } from "vitest";
import {
  adminOnboardingMailFlowIds,
  configurableMailFlowIds,
  mailFlowById,
  membershipMailFlows,
  missingRequiredTemplateVariables,
  resolveMailFlowControl,
  standardMailFlows,
  templateVariables,
} from "../../backend/vercel/modules/membership/mailFlowCatalog";

describe("standard e-mail workflow catalogue", () => {
  test("defines six configurable business flows and two separate mandatory Admin flows", () => {
    expect(configurableMailFlowIds).toHaveLength(6);
    expect(adminOnboardingMailFlowIds).toHaveLength(2);
    expect(standardMailFlows).toHaveLength(8);
    expect(new Set(standardMailFlows.map((flow) => flow.id)).size).toBe(8);
    expect(membershipMailFlows.map((flow) => flow.id)).toEqual([
      "membership_approved",
      "membership_rejected",
      "membership_renewal",
      "membership_deactivated",
      "membership_renewal_completed",
    ]);
  });

  test("keeps Admin invitation and access confirmation active and automatic", () => {
    for (const id of adminOnboardingMailFlowIds) {
      expect(resolveMailFlowControl(mailFlowById[id], {
        isActive: false,
        sendAutomatically: false,
      })).toEqual({ isActive: true, sendAutomatically: true });
    }
  });

  test("allows Super Admin control of the six configurable flows", () => {
    expect(resolveMailFlowControl(mailFlowById.membership_renewal, {
      isActive: true,
      sendAutomatically: false,
    })).toEqual({ isActive: true, sendAutomatically: false });
  });

  test("finds subject and body variables and reports missing security variables", () => {
    expect([...templateVariables("Hello {full_name}", "Visit {password_setup_url}")])
      .toEqual(["full_name", "password_setup_url"]);
    const missing = missingRequiredTemplateVariables(
      mailFlowById.admin_access_invitation,
      "Set up access for {full_name}",
      "Use {password_setup_url} before {setup_link_expiry}",
    );
    expect(missing).toContain("membership_id");
    expect(missing).toContain("password_rules");
    expect(missing).not.toContain("full_name");
  });

  test("exposes fixed frozen identities", () => {
    expect(Object.isFrozen(standardMailFlows)).toBe(true);
    expect(Object.isFrozen(mailFlowById.admin_access_invitation)).toBe(true);
  });
});
