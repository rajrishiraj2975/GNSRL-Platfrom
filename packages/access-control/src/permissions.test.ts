import assert from "node:assert/strict";
import test from "node:test";

import {
  permissionCatalogue,
  permissionCodes,
  permissionDefinition,
  validateRolePermissions,
} from "./permissions.ts";

test("permission catalogue uses unique stable domain.resource.action codes", () => {
  assert.equal(new Set(permissionCodes).size, permissionCodes.length);
  for (const permission of permissionCatalogue) {
    assert.match(permission.code, /^[a-z]+\.[a-z_]+\.[a-z_]+$/);
    assert.equal(permission.label.trim().length > 0, true);
  }
  assert.equal(permissionDefinition("membership.member.edit").label, "Edit Members");
  assert.equal(permissionDefinition("membership.form.manage").label, "Manage Membership Form");
  assert.equal(permissionDefinition("membership.id.configure").label, "Configure Membership IDs");
  assert.equal(permissionDefinition("access.account_change.review").delegable, true);
  assert.equal(permissionDefinition("access.password_reset.review").label, "Review Password Resets");
  assert.equal(permissionDefinition("content.library.manage_placement").area, "Library");
  assert.deepEqual(permissionDefinition("content.insight.manage_sources").prerequisites, ["content.insight.view", "content.insight.approve"]);
  assert.equal(permissionDefinition("notifications.sender.configure").delegable, false);
  assert.equal(permissionDefinition("audit.record.delete").delegable, false);
});

test("a valid ordinary role is normalized into catalogue order", () => {
  const result = validateRolePermissions([
    "membership.renewal.complete",
    "membership.renewal.view",
    "content.library.publish",
    "content.library.view",
    "content.library.manage_placement",
  ]);

  assert.equal(result.valid, true);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.permissions, [
    "content.library.view",
    "content.library.publish",
    "content.library.manage_placement",
    "membership.renewal.view",
    "membership.renewal.complete",
  ]);
});

test("ordinary roles cannot receive protected Super Admin or Audit authority", () => {
  const result = validateRolePermissions([
    "access.super_admin.appoint",
    "audit.record.delete",
  ]);

  assert.equal(result.valid, false);
  assert.deepEqual(result.issues.map((issue) => issue.code), [
    "NON_DELEGABLE_PERMISSION",
    "NON_DELEGABLE_PERMISSION",
  ]);
});

test("placement permission requires both view and publish", () => {
  const result = validateRolePermissions(["content.insight.manage_placement"]);

  assert.equal(result.valid, false);
  assert.deepEqual(
    result.issues.map((issue) => [issue.code, issue.requiredPermission]),
    [
      ["MISSING_PERMISSION_DEPENDENCY", "content.insight.view"],
      ["MISSING_PERMISSION_DEPENDENCY", "content.insight.publish"],
    ],
  );
});

test("hidden actions require their page authority", () => {
  const result = validateRolePermissions([
    "membership.application.decide",
    "membership.member.change_status",
    "membership.renewal.complete",
    "notifications.flow.control",
    "notifications.delivery.view",
    "contact.enquiry.reply",
    "content.program.approve",
  ]);

  assert.equal(result.valid, false);
  assert.deepEqual(
    result.issues.map((issue) => issue.requiredPermission),
    [
      "membership.application.view",
      "membership.application.review",
      "membership.member.edit",
      "membership.renewal.view",
      "notifications.email.view",
      "notifications.template.edit",
      "notifications.email.view",
      "contact.enquiry.view",
      "content.program.view",
    ],
  );
});

test("unknown, blank and repeated permission assignments fail closed", () => {
  const result = validateRolePermissions([
    "membership.member.edit",
    "membership.member.edit",
    "members",
    " ",
  ]);

  assert.equal(result.valid, false);
  assert.deepEqual(result.permissions, ["membership.member.edit"]);
  assert.deepEqual(result.issues.map((issue) => issue.code), [
    "DUPLICATE_PERMISSION",
    "UNKNOWN_PERMISSION",
    "UNKNOWN_PERMISSION",
  ]);
});
