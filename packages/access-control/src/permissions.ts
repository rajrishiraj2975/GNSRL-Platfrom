export type PermissionArea =
  | "Library"
  | "Insights"
  | "Programs"
  | "Membership"
  | "Renewals"
  | "E-mail"
  | "Contact"
  | "Website"
  | "Audit"
  | "Access";

export const permissionCodes = [
  "content.library.view",
  "content.library.create_edit",
  "content.library.submit",
  "content.library.approve",
  "content.library.publish",
  "content.library.manage_placement",
  "content.library.unpublish",
  "content.library.delete_restore",
  "content.insight.view",
  "content.insight.create_edit",
  "content.insight.submit",
  "content.insight.approve",
  "content.insight.publish",
  "content.insight.manage_placement",
  "content.insight.manage_sources",
  "content.insight.unpublish",
  "content.insight.delete_restore",
  "content.program.view",
  "content.program.create_edit",
  "content.program.submit",
  "content.program.approve",
  "content.program.publish",
  "content.program.manage_placement",
  "content.program.unpublish",
  "content.program.delete_restore",
  "membership.application.view",
  "membership.application.review",
  "membership.application.decide",
  "membership.form.manage",
  "membership.id.configure",
  "membership.member.edit",
  "membership.member.change_email",
  "membership.member.change_status",
  "membership.profile.manage_visibility",
  "membership.profile.approve",
  "membership.renewal.view",
  "membership.renewal.start",
  "membership.renewal.record_payment",
  "membership.renewal.complete",
  "membership.renewal.correct_payment",
  "membership.renewal.cancel",
  "notifications.email.view",
  "notifications.template.edit",
  "notifications.email.test_send",
  "notifications.flow.control",
  "notifications.delivery.view",
  "notifications.delivery.retry",
  "contact.enquiry.view",
  "contact.enquiry.reply",
  "contact.enquiry.change_status",
  "contact.details.edit",
  "website.social.edit",
  "website.legal.edit",
  "website.settings.edit",
  "notifications.sender.configure",
  "audit.record.view",
  "audit.record.export",
  "audit.record.delete",
  "access.account_change.review",
  "access.password_reset.review",
  "access.role.manage",
  "access.role.assign",
  "access.invitation.send",
  "access.super_admin.appoint",
  "access.super_admin.revoke",
  "access.primary_admin.manage_identity",
] as const;

export type PermissionCode = (typeof permissionCodes)[number];

export interface PermissionDefinition {
  code: PermissionCode;
  label: string;
  area: PermissionArea;
  delegable: boolean;
  prerequisites: readonly PermissionCode[];
}

type PermissionMetadata = Omit<PermissionDefinition, "code" | "prerequisites"> & {
  prerequisites?: readonly PermissionCode[];
};

const metadata: Record<PermissionCode, PermissionMetadata> = {
  "content.library.view": { label: "View Library", area: "Library", delegable: true },
  "content.library.create_edit": { label: "Create / Edit Library", area: "Library", delegable: true, prerequisites: ["content.library.view"] },
  "content.library.submit": { label: "Submit Library", area: "Library", delegable: true, prerequisites: ["content.library.view"] },
  "content.library.approve": { label: "Approve Library", area: "Library", delegable: true, prerequisites: ["content.library.view"] },
  "content.library.publish": { label: "Publish Library", area: "Library", delegable: true, prerequisites: ["content.library.view"] },
  "content.library.manage_placement": { label: "Manage Library Placement", area: "Library", delegable: true, prerequisites: ["content.library.view", "content.library.publish"] },
  "content.library.unpublish": { label: "Unpublish Library", area: "Library", delegable: true, prerequisites: ["content.library.view"] },
  "content.library.delete_restore": { label: "Delete / Restore Library", area: "Library", delegable: true, prerequisites: ["content.library.view"] },
  "content.insight.view": { label: "View Insights", area: "Insights", delegable: true },
  "content.insight.create_edit": { label: "Create / Edit Insights", area: "Insights", delegable: true, prerequisites: ["content.insight.view"] },
  "content.insight.submit": { label: "Submit Insights", area: "Insights", delegable: true, prerequisites: ["content.insight.view"] },
  "content.insight.approve": { label: "Approve Insights", area: "Insights", delegable: true, prerequisites: ["content.insight.view"] },
  "content.insight.publish": { label: "Publish Insights", area: "Insights", delegable: true, prerequisites: ["content.insight.view"] },
  "content.insight.manage_placement": { label: "Manage Insight Placement", area: "Insights", delegable: true, prerequisites: ["content.insight.view", "content.insight.publish"] },
  "content.insight.manage_sources": { label: "Manage News Sources", area: "Insights", delegable: true, prerequisites: ["content.insight.view", "content.insight.approve"] },
  "content.insight.unpublish": { label: "Unpublish Insights", area: "Insights", delegable: true, prerequisites: ["content.insight.view"] },
  "content.insight.delete_restore": { label: "Delete / Restore Insights", area: "Insights", delegable: true, prerequisites: ["content.insight.view"] },
  "content.program.view": { label: "View Programs", area: "Programs", delegable: true },
  "content.program.create_edit": { label: "Create / Edit Programs", area: "Programs", delegable: true, prerequisites: ["content.program.view"] },
  "content.program.submit": { label: "Submit Programs", area: "Programs", delegable: true, prerequisites: ["content.program.view"] },
  "content.program.approve": { label: "Approve Programs", area: "Programs", delegable: true, prerequisites: ["content.program.view"] },
  "content.program.publish": { label: "Publish Programs", area: "Programs", delegable: true, prerequisites: ["content.program.view"] },
  "content.program.manage_placement": { label: "Manage Program Placement", area: "Programs", delegable: true, prerequisites: ["content.program.view", "content.program.publish"] },
  "content.program.unpublish": { label: "Unpublish Programs", area: "Programs", delegable: true, prerequisites: ["content.program.view"] },
  "content.program.delete_restore": { label: "Delete / Restore Programs", area: "Programs", delegable: true, prerequisites: ["content.program.view"] },
  "membership.application.view": { label: "View Applications", area: "Membership", delegable: true },
  "membership.application.review": { label: "Review Applications", area: "Membership", delegable: true, prerequisites: ["membership.application.view"] },
  "membership.application.decide": { label: "Approve / Reject Applications", area: "Membership", delegable: true, prerequisites: ["membership.application.view", "membership.application.review"] },
  "membership.form.manage": { label: "Manage Membership Form", area: "Membership", delegable: true },
  "membership.id.configure": { label: "Configure Membership IDs", area: "Membership", delegable: true },
  "membership.member.edit": { label: "Edit Members", area: "Membership", delegable: true },
  "membership.member.change_email": { label: "Change Registration E-mail", area: "Membership", delegable: true, prerequisites: ["membership.member.edit"] },
  "membership.member.change_status": { label: "Change Member Status", area: "Membership", delegable: true, prerequisites: ["membership.member.edit"] },
  "membership.profile.manage_visibility": { label: "Manage Public Member Placement", area: "Membership", delegable: true, prerequisites: ["membership.member.edit"] },
  "membership.profile.approve": { label: "Approve Member Profiles", area: "Membership", delegable: true, prerequisites: ["membership.member.edit"] },
  "membership.renewal.view": { label: "View Renewals", area: "Renewals", delegable: true },
  "membership.renewal.start": { label: "Start Renewal", area: "Renewals", delegable: true, prerequisites: ["membership.renewal.view"] },
  "membership.renewal.record_payment": { label: "Record Payment", area: "Renewals", delegable: true, prerequisites: ["membership.renewal.view"] },
  "membership.renewal.complete": { label: "Complete Renewal", area: "Renewals", delegable: true, prerequisites: ["membership.renewal.view"] },
  "membership.renewal.correct_payment": { label: "Correct Payment", area: "Renewals", delegable: true, prerequisites: ["membership.renewal.view"] },
  "membership.renewal.cancel": { label: "Cancel Renewal", area: "Renewals", delegable: true, prerequisites: ["membership.renewal.view"] },
  "notifications.email.view": { label: "View E-mail", area: "E-mail", delegable: true },
  "notifications.template.edit": { label: "Edit Templates", area: "E-mail", delegable: true, prerequisites: ["notifications.email.view"] },
  "notifications.email.test_send": { label: "Send Test E-mail", area: "E-mail", delegable: true, prerequisites: ["notifications.email.view"] },
  "notifications.flow.control": { label: "Control Optional Flows", area: "E-mail", delegable: true, prerequisites: ["notifications.email.view", "notifications.template.edit"] },
  "notifications.delivery.view": { label: "View Deliveries", area: "E-mail", delegable: true, prerequisites: ["notifications.email.view"] },
  "notifications.delivery.retry": { label: "Retry Failed Deliveries", area: "E-mail", delegable: true, prerequisites: ["notifications.delivery.view"] },
  "contact.enquiry.view": { label: "View Enquiries", area: "Contact", delegable: true },
  "contact.enquiry.reply": { label: "Reply to Enquiries", area: "Contact", delegable: true, prerequisites: ["contact.enquiry.view"] },
  "contact.enquiry.change_status": { label: "Change Enquiry Status", area: "Contact", delegable: true, prerequisites: ["contact.enquiry.view"] },
  "contact.details.edit": { label: "Edit Contact Details", area: "Contact", delegable: true },
  "website.social.edit": { label: "Edit Social Links", area: "Website", delegable: true },
  "website.legal.edit": { label: "Edit Legal Content", area: "Website", delegable: true },
  "website.settings.edit": { label: "Edit Website Settings", area: "Website", delegable: true },
  "notifications.sender.configure": { label: "Configure System Sender", area: "E-mail", delegable: false },
  "audit.record.view": { label: "View Audit Records", area: "Audit", delegable: false },
  "audit.record.export": { label: "Export Audit Records", area: "Audit", delegable: false },
  "audit.record.delete": { label: "Delete Audit Records", area: "Audit", delegable: false },
  "access.account_change.review": { label: "Review Account Changes", area: "Access", delegable: true },
  "access.password_reset.review": { label: "Review Password Resets", area: "Access", delegable: true },
  "access.role.manage": { label: "Manage Roles", area: "Access", delegable: false },
  "access.role.assign": { label: "Assign Roles", area: "Access", delegable: false },
  "access.invitation.send": { label: "Send Admin Invitations", area: "Access", delegable: false },
  "access.super_admin.appoint": { label: "Appoint Second Super Admin", area: "Access", delegable: false },
  "access.super_admin.revoke": { label: "Revoke Second Super Admin", area: "Access", delegable: false },
  "access.primary_admin.manage_identity": { label: "Manage Primary Super Admin Identity", area: "Access", delegable: false },
};

export const permissionCatalogue: readonly PermissionDefinition[] = permissionCodes.map((code) => ({
  code,
  ...metadata[code],
  prerequisites: metadata[code].prerequisites ?? [],
}));

const definitionsByCode = new Map(permissionCatalogue.map((definition) => [definition.code, definition]));

export const isPermissionCode = (value: string): value is PermissionCode => definitionsByCode.has(value as PermissionCode);

export const permissionDefinition = (code: PermissionCode): PermissionDefinition => {
  const definition = definitionsByCode.get(code);
  if (!definition) throw new Error(`Permission catalogue is missing ${code}`);
  return definition;
};

export type PermissionValidationIssueCode =
  | "UNKNOWN_PERMISSION"
  | "DUPLICATE_PERMISSION"
  | "NON_DELEGABLE_PERMISSION"
  | "MISSING_PERMISSION_DEPENDENCY";

export interface PermissionValidationIssue {
  code: PermissionValidationIssueCode;
  permission: string;
  requiredPermission?: PermissionCode;
  message: string;
}

export interface PermissionValidationResult {
  valid: boolean;
  permissions: readonly PermissionCode[];
  issues: readonly PermissionValidationIssue[];
}

export function validateRolePermissions(values: readonly string[]): PermissionValidationResult {
  const supplied = new Set<string>();
  const accepted = new Set<PermissionCode>();
  const issues: PermissionValidationIssue[] = [];

  for (const rawValue of values) {
    const value = rawValue.trim();
    if (!isPermissionCode(value)) {
      issues.push({ code: "UNKNOWN_PERMISSION", permission: value, message: `Unknown permission: ${value || "(blank)"}` });
      continue;
    }
    if (supplied.has(value)) {
      issues.push({ code: "DUPLICATE_PERMISSION", permission: value, message: `Permission is repeated: ${value}` });
      continue;
    }
    supplied.add(value);
    accepted.add(value);
    if (!permissionDefinition(value).delegable) {
      issues.push({ code: "NON_DELEGABLE_PERMISSION", permission: value, message: `${value} is reserved and cannot be granted through a role` });
    }
  }

  for (const permission of accepted) {
    for (const prerequisite of permissionDefinition(permission).prerequisites) {
      if (!accepted.has(prerequisite)) {
        issues.push({
          code: "MISSING_PERMISSION_DEPENDENCY",
          permission,
          requiredPermission: prerequisite,
          message: `${permission} also requires ${prerequisite}`,
        });
      }
    }
  }

  return {
    valid: issues.length === 0,
    permissions: permissionCodes.filter((code) => accepted.has(code)),
    issues,
  };
}
