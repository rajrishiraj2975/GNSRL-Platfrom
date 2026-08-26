import assert from "node:assert/strict";
import test from "node:test";

import {
  acceptsLoginEmail,
  changePrimaryLoginEmail,
  primaryCommunicationEmail,
  setSecondaryLoginEmail,
  validateLoginIdentity,
} from "./login-identity.ts";

test("a verified Primary and Secondary E-mail resolve to one user identity", () => {
  const result = validateLoginIdentity("primary-owner-id", [
    { email: " Primary@Example.ORG ", kind: "primary", verified: true },
    { email: "secondary@example.org", kind: "secondary", verified: true },
  ]);

  assert.equal(result.valid, true);
  if (result.valid) {
    assert.deepEqual(result.identity.acceptedLoginEmails, [
      "primary@example.org",
      "secondary@example.org",
    ]);
    assert.equal(acceptsLoginEmail(result.identity, "SECONDARY@example.org"), true);
    assert.equal(primaryCommunicationEmail(result.identity), "primary@example.org");
  }
});

test("invalid, unverified, duplicate, missing and excess addresses fail closed", () => {
  const result = validateLoginIdentity(1, [
    { email: "not-an-email", kind: "secondary", verified: false },
    { email: "NOT-AN-EMAIL", kind: "secondary", verified: true },
    { email: "third@example.org", kind: "secondary", verified: true },
  ]);

  assert.equal(result.valid, false);
  if (!result.valid) {
    assert.deepEqual(result.issues.map((issue) => issue.code), [
      "TOO_MANY_ADDRESSES",
      "PRIMARY_REQUIRED",
      "INVALID_EMAIL",
      "UNVERIFIED_ADDRESS",
      "INVALID_EMAIL",
      "DUPLICATE_ADDRESS",
    ]);
  }
});

test("verified primary change makes the new address the communication destination", () => {
  const validated = validateLoginIdentity(12, [
    { email: "old-primary@example.org", kind: "primary", verified: true },
    { email: "old-secondary@example.org", kind: "secondary", verified: true },
  ]);
  assert.equal(validated.valid, true);
  if (!validated.valid) return;

  const changed = changePrimaryLoginEmail({
    identity: validated.identity,
    newEmail: "new-primary@example.org",
    newEmailVerified: true,
    globallyUnique: true,
    retainPreviousPrimaryAsSecondary: true,
  });
  assert.equal(changed.allowed, true);
  if (changed.allowed) {
    assert.equal(changed.sessionsMustEnd, true);
    assert.equal(changed.identity.primaryEmail, "new-primary@example.org");
    assert.equal(changed.identity.secondaryEmail, "old-primary@example.org");
    assert.deepEqual(changed.identity.acceptedLoginEmails, [
      "new-primary@example.org",
      "old-primary@example.org",
    ]);
  }
});

test("primary change requires verification and global uniqueness", () => {
  const validated = validateLoginIdentity(12, [
    { email: "primary@example.org", kind: "primary", verified: true },
  ]);
  assert.equal(validated.valid, true);
  if (!validated.valid) return;

  const unverified = changePrimaryLoginEmail({
    identity: validated.identity,
    newEmail: "new@example.org",
    newEmailVerified: false,
    globallyUnique: true,
    retainPreviousPrimaryAsSecondary: false,
  });
  assert.equal(unverified.allowed, false);
  if (!unverified.allowed) assert.equal(unverified.code, "EMAIL_NOT_VERIFIED");

  const duplicate = changePrimaryLoginEmail({
    identity: validated.identity,
    newEmail: "used@example.org",
    newEmailVerified: true,
    globallyUnique: false,
    retainPreviousPrimaryAsSecondary: false,
  });
  assert.equal(duplicate.allowed, false);
  if (!duplicate.allowed) assert.equal(duplicate.code, "EMAIL_NOT_UNIQUE");
});

test("a verified globally unique Secondary E-mail can be added or removed", () => {
  const validated = validateLoginIdentity("owner-id", [
    { email: "primary@example.org", kind: "primary", verified: true },
  ]);
  assert.equal(validated.valid, true);
  if (!validated.valid) return;

  const added = setSecondaryLoginEmail({
    identity: validated.identity,
    newEmail: "secondary@example.org",
    newEmailVerified: true,
    globallyUnique: true,
  });
  assert.equal(added.allowed, true);
  if (!added.allowed) return;
  assert.equal(added.sessionsMustEnd, false);
  assert.deepEqual(added.identity.acceptedLoginEmails, [
    "primary@example.org",
    "secondary@example.org",
  ]);

  const removed = setSecondaryLoginEmail({
    identity: added.identity,
    newEmail: null,
    newEmailVerified: false,
    globallyUnique: true,
  });
  assert.equal(removed.allowed, true);
  if (removed.allowed) assert.deepEqual(removed.identity.acceptedLoginEmails, ["primary@example.org"]);
});

test("a Secondary E-mail cannot duplicate the Primary or another user", () => {
  const validated = validateLoginIdentity("owner-id", [
    { email: "primary@example.org", kind: "primary", verified: true },
  ]);
  assert.equal(validated.valid, true);
  if (!validated.valid) return;

  const matchesPrimary = setSecondaryLoginEmail({
    identity: validated.identity,
    newEmail: "PRIMARY@example.org",
    newEmailVerified: true,
    globallyUnique: true,
  });
  assert.equal(matchesPrimary.allowed, false);
  if (!matchesPrimary.allowed) assert.equal(matchesPrimary.code, "EMAIL_MATCHES_PRIMARY");

  const duplicate = setSecondaryLoginEmail({
    identity: validated.identity,
    newEmail: "used@example.org",
    newEmailVerified: true,
    globallyUnique: false,
  });
  assert.equal(duplicate.allowed, false);
  if (!duplicate.allowed) assert.equal(duplicate.code, "EMAIL_NOT_UNIQUE");
});
