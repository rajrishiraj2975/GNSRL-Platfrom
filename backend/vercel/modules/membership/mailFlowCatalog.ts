export const configurableMailFlowIds = [
  "general",
  "membership_approved",
  "membership_rejected",
  "membership_renewal",
  "membership_deactivated",
  "membership_renewal_completed",
] as const;

export const adminOnboardingMailFlowIds = [
  "admin_access_invitation",
  "admin_role_access_confirmation",
] as const;

export const adminSecurityMailFlowIds = [
  "admin_password_reset",
  "admin_password_changed",
] as const;

export type ConfigurableMailFlowId = typeof configurableMailFlowIds[number];
export type AdminOnboardingMailFlowId = typeof adminOnboardingMailFlowIds[number];
export type AdminSecurityMailFlowId = typeof adminSecurityMailFlowIds[number];
export type StandardMailFlowId = ConfigurableMailFlowId | AdminOnboardingMailFlowId | AdminSecurityMailFlowId;

export interface StandardMailFlowDefinition {
  readonly id: StandardMailFlowId;
  readonly name: string;
  readonly trigger: string;
  readonly category: "enquiry" | "membership" | "admin_access" | "admin_security";
  readonly control: "sa_configurable" | "mandatory_automatic";
  readonly supportsSchedule: boolean;
  readonly requiredVariables: readonly string[];
  readonly optionalVariables: readonly string[];
}

const define = (definition: StandardMailFlowDefinition) => Object.freeze({
  ...definition,
  requiredVariables: Object.freeze([...definition.requiredVariables]),
  optionalVariables: Object.freeze([...definition.optionalVariables]),
});

export const standardMailFlows: readonly StandardMailFlowDefinition[] = Object.freeze([
  define({
    id: "general",
    name: "General Enquiry",
    trigger: "Public enquiry is saved",
    category: "enquiry",
    control: "sa_configurable",
    supportsSchedule: false,
    requiredVariables: ["full_name", "email", "description"],
    optionalVariables: ["mobile", "area_of_interest"],
  }),
  define({
    id: "membership_approved",
    name: "Membership Approved",
    trigger: "Approval transaction commits",
    category: "membership",
    control: "sa_configurable",
    supportsSchedule: false,
    requiredVariables: ["full_name", "membership_id", "membership_start_date"],
    optionalVariables: ["membership_end_date", "registration_email"],
  }),
  define({
    id: "membership_rejected",
    name: "Membership Rejected",
    trigger: "Rejection transaction commits",
    category: "membership",
    control: "sa_configurable",
    supportsSchedule: false,
    requiredVariables: ["full_name"],
    optionalVariables: ["registration_email", "rejection_reason"],
  }),
  define({
    id: "membership_renewal",
    name: "Renewal Reminder",
    trigger: "Membership enters the configured renewal window",
    category: "membership",
    control: "sa_configurable",
    supportsSchedule: true,
    requiredVariables: ["full_name", "membership_id", "membership_end_date", "renewal_days_remaining"],
    optionalVariables: ["renewal_url", "support_email"],
  }),
  define({
    id: "membership_deactivated",
    name: "Membership Deactivated",
    trigger: "Deactivation and session suspension transaction commits",
    category: "membership",
    control: "sa_configurable",
    supportsSchedule: false,
    requiredVariables: ["full_name", "membership_id"],
    optionalVariables: ["deactivation_reason", "support_email"],
  }),
  define({
    id: "membership_renewal_completed",
    name: "Renewal Completed",
    trigger: "Renewal and payment transaction commits",
    category: "membership",
    control: "sa_configurable",
    supportsSchedule: false,
    requiredVariables: ["full_name", "membership_id", "membership_start_date", "membership_end_date"],
    optionalVariables: ["receipt_number", "payment_amount", "payment_currency", "support_email"],
  }),
  define({
    id: "admin_access_invitation",
    name: "Admin Access Invitation",
    trigger: "An eligible member receives approved Admin roles",
    category: "admin_access",
    control: "mandatory_automatic",
    supportsSchedule: false,
    requiredVariables: [
      "full_name",
      "registration_email",
      "membership_id",
      "role_names",
      "assigned_by_name",
      "password_setup_url",
      "setup_link_expiry",
      "password_rules",
      "support_email",
    ],
    optionalVariables: [],
  }),
  define({
    id: "admin_role_access_confirmation",
    name: "Admin Role & Access Confirmation",
    trigger: "Password setup completes or Admin access later changes",
    category: "admin_access",
    control: "mandatory_automatic",
    supportsSchedule: false,
    requiredVariables: [
      "full_name",
      "admin_level",
      "role_names",
      "permission_list",
      "approval_scope_list",
      "access_status",
      "access_effective_at",
      "access_change_summary",
      "access_intro",
      "login_email_guidance",
      "admin_login_url",
      "support_email",
    ],
    optionalVariables: [],
  }),
  define({
    id: "admin_password_reset",
    name: "Admin Password Reset",
    trigger: "An administrator requests secure password recovery",
    category: "admin_security",
    control: "mandatory_automatic",
    supportsSchedule: false,
    requiredVariables: ["full_name", "password_reset_url", "link_expiry"],
    optionalVariables: [],
  }),
  define({
    id: "admin_password_changed",
    name: "Admin Password Changed",
    trigger: "An existing administrator password is successfully replaced",
    category: "admin_security",
    control: "mandatory_automatic",
    supportsSchedule: false,
    requiredVariables: ["full_name", "password_changed_at", "session_status", "admin_login_url", "support_email"],
    optionalVariables: [],
  }),
]);

export const mailFlowById = Object.freeze(Object.fromEntries(
  standardMailFlows.map((flow) => [flow.id, flow]),
) as Record<StandardMailFlowId, StandardMailFlowDefinition>);

export const membershipMailFlows = Object.freeze(
  standardMailFlows.filter((flow) => flow.category === "membership"),
);

export const resolveMailFlowControl = (
  flow: StandardMailFlowDefinition,
  requested: { isActive?: boolean; sendAutomatically?: boolean },
) => flow.control === "mandatory_automatic"
  ? { isActive: true, sendAutomatically: true } as const
  : {
      isActive: requested.isActive ?? false,
      sendAutomatically: requested.sendAutomatically ?? false,
    } as const;

const variablePattern = /\{([a-z][a-z0-9_]*)\}/g;

export const templateVariables = (subject: string, content: string) => new Set(
  [...`${subject}\n${content}`.matchAll(variablePattern)].map((match) => match[1]),
);

export const missingRequiredTemplateVariables = (
  flow: StandardMailFlowDefinition,
  subject: string,
  content: string,
) => {
  const present = templateVariables(subject, content);
  return flow.requiredVariables.filter((variable) => !present.has(variable));
};
