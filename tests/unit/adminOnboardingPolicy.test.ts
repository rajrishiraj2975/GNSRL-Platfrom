import { describe, expect, test } from "vitest";
import { decideAdminRoleAssignment, invitationExpiryHours } from "../../backend/vercel/modules/adminAccess/adminOnboardingPolicy";

describe("Admin onboarding policy", () => {
  const active = {
    currentRoleIds: [1],
    nextRoleIds: [1],
    isActive: true,
    forcePasswordChange: false,
    invitationStatus: "active" as const,
  };

  test("requires an invitation for a first role grant", () => {
    expect(decideAdminRoleAssignment({ ...active, currentRoleIds: [], nextRoleIds: [2] }))
      .toBe("invitation_required");
  });

  test("reissues an invitation when pending access materially changes", () => {
    expect(decideAdminRoleAssignment({
      ...active,
      currentRoleIds: [1],
      nextRoleIds: [2],
      isActive: false,
      forcePasswordChange: true,
      invitationStatus: "pending",
    })).toBe("invitation_required");
  });

  test("distinguishes established role changes and full revocation", () => {
    expect(decideAdminRoleAssignment({ ...active, nextRoleIds: [2] })).toBe("access_changed");
    expect(decideAdminRoleAssignment({ ...active, nextRoleIds: [] })).toBe("access_revoked");
  });

  test("does not send access mail when the normalized role set is unchanged", () => {
    expect(decideAdminRoleAssignment({ ...active, currentRoleIds: [2, 1], nextRoleIds: [1, 2, 2] }))
      .toBe("unchanged");
  });

  test("permits an explicit invitation resend and bounds expiry configuration", () => {
    expect(decideAdminRoleAssignment({ ...active, resendInvitation: true })).toBe("invitation_required");
    expect(invitationExpiryHours(48)).toBe(48);
    expect(invitationExpiryHours(0)).toBe(24);
    expect(invitationExpiryHours(200)).toBe(24);
  });
});
