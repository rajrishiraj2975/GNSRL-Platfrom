import assert from "node:assert/strict";
import test from "node:test";

import {
  evaluateSuperAdminMutation,
  primaryAccountMutationAllowed,
  validateSuperAdminRegistry,
  type SuperAdminCandidate,
  type SuperAdminRegistry,
} from "./super-admin.ts";

const primaryUserId = "owner-immutable-user-id";
const eligibleCandidate: SuperAdminCandidate = {
  userId: "candidate-2",
  membershipApproved: true,
  membershipStatus: "active",
  primaryEmailVerified: true,
};

const registry = (secondaryUserId: string | null = null): SuperAdminRegistry => ({
  primaryUserId,
  secondaryUserId,
});

test("registry shape makes a third Super Admin slot impossible", () => {
  assert.deepEqual(validateSuperAdminRegistry(registry()), []);
  assert.deepEqual(validateSuperAdminRegistry(registry(primaryUserId)).map((issue) => issue.code), [
    "SLOTS_MUST_BE_DISTINCT",
  ]);
  assert.deepEqual(validateSuperAdminRegistry({ primaryUserId: "", secondaryUserId: null }).map((issue) => issue.code), [
    "PRIMARY_REQUIRED",
  ]);
});

test("only the protected Primary user can appoint the Second SA", () => {
  const denied = evaluateSuperAdminMutation({
    actorUserId: "another-super-admin",
    recentAuthentication: true,
    registry: registry(),
    mutation: { kind: "appoint", candidate: eligibleCandidate },
  });
  assert.equal(denied.allowed, false);
  if (!denied.allowed) assert.equal(denied.code, "PRIMARY_ONLY");

  const staleAuthentication = evaluateSuperAdminMutation({
    actorUserId: primaryUserId,
    recentAuthentication: false,
    registry: registry(),
    mutation: { kind: "appoint", candidate: eligibleCandidate },
  });
  assert.equal(staleAuthentication.allowed, false);
  if (!staleAuthentication.allowed) assert.equal(staleAuthentication.code, "RECENT_AUTHENTICATION_REQUIRED");
});

test("appointment requires an eligible, active member with verified Primary E-mail", () => {
  const cases: Array<[Partial<SuperAdminCandidate>, string]> = [
    [{ membershipApproved: false }, "CANDIDATE_NOT_APPROVED"],
    [{ membershipStatus: "expired" }, "CANDIDATE_NOT_ACTIVE"],
    [{ membershipStatus: "deactivated" }, "CANDIDATE_NOT_ACTIVE"],
    [{ primaryEmailVerified: false }, "CANDIDATE_EMAIL_NOT_VERIFIED"],
    [{ userId: primaryUserId }, "CANDIDATE_IS_PRIMARY"],
  ];

  for (const [change, expectedCode] of cases) {
    const decision = evaluateSuperAdminMutation({
      actorUserId: primaryUserId,
      recentAuthentication: true,
      registry: registry(),
      mutation: { kind: "appoint", candidate: { ...eligibleCandidate, ...change } },
    });
    assert.equal(decision.allowed, false);
    if (!decision.allowed) assert.equal(decision.code, expectedCode);
  }
});

test("appointment occupies only the Second slot and ends candidate sessions", () => {
  const decision = evaluateSuperAdminMutation({
    actorUserId: primaryUserId,
    recentAuthentication: true,
    registry: registry(),
    mutation: { kind: "appoint", candidate: eligibleCandidate },
  });

  assert.equal(decision.allowed, true);
  if (decision.allowed) {
    assert.deepEqual(decision.nextRegistry, registry("candidate-2"));
    assert.deepEqual(decision.sessionUserIdsToEnd, ["candidate-2"]);
  }
});

test("an occupied slot rejects appointment and only its exact holder can be revoked", () => {
  const occupied = registry("current-secondary");
  const appoint = evaluateSuperAdminMutation({
    actorUserId: primaryUserId,
    recentAuthentication: true,
    registry: occupied,
    mutation: { kind: "appoint", candidate: eligibleCandidate },
  });
  assert.equal(appoint.allowed, false);
  if (!appoint.allowed) assert.equal(appoint.code, "SECONDARY_SLOT_OCCUPIED");

  const wrongTarget = evaluateSuperAdminMutation({
    actorUserId: primaryUserId,
    recentAuthentication: true,
    registry: occupied,
    mutation: { kind: "revoke", targetUserId: "someone-else" },
  });
  assert.equal(wrongTarget.allowed, false);
  if (!wrongTarget.allowed) assert.equal(wrongTarget.code, "SECONDARY_TARGET_MISMATCH");

  const revoke = evaluateSuperAdminMutation({
    actorUserId: primaryUserId,
    recentAuthentication: true,
    registry: occupied,
    mutation: { kind: "revoke", targetUserId: "current-secondary" },
  });
  assert.equal(revoke.allowed, true);
  if (revoke.allowed) {
    assert.deepEqual(revoke.nextRegistry, registry());
    assert.deepEqual(revoke.sessionUserIdsToEnd, ["current-secondary"]);
  }
});

test("replacement ends sessions for both the outgoing and incoming Second SA", () => {
  const decision = evaluateSuperAdminMutation({
    actorUserId: primaryUserId,
    recentAuthentication: true,
    registry: registry("outgoing-secondary"),
    mutation: {
      kind: "replace",
      targetUserId: "outgoing-secondary",
      candidate: eligibleCandidate,
    },
  });

  assert.equal(decision.allowed, true);
  if (decision.allowed) {
    assert.deepEqual(decision.nextRegistry, registry("candidate-2"));
    assert.deepEqual(decision.sessionUserIdsToEnd, ["outgoing-secondary", "candidate-2"]);
  }
});

test("the bound Primary user cannot be demoted, deactivated or deleted", () => {
  for (const mutation of ["demote", "deactivate", "delete"] as const) {
    assert.equal(primaryAccountMutationAllowed(registry(), primaryUserId, mutation), false);
  }
  assert.equal(primaryAccountMutationAllowed(registry(), primaryUserId, "change_login_email"), true);
  assert.equal(primaryAccountMutationAllowed(registry(), "ordinary-admin", "delete"), true);
});
