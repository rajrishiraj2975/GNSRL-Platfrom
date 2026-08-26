import type { AdminPermission, AdminSection } from "./types";

export const adminSectionPaths: Record<AdminSection, string> = {
  membershipRequests: "/admin/membership/applications",
  members: "/admin/membership/members",
  renewals: "/admin/membership/renewals",
  membershipForm: "/admin/membership/form",
  membershipId: "/admin/membership/member-ids",
  passwordResets: "/admin/membership/approvals",
  programs: "/admin/content/programs",
  publications: "/admin/content/library",
  insights: "/admin/content/insights",
  partners: "/admin/content/partners",
  contactEnquiries: "/admin/contact/enquiries",
  contact: "/admin/contact/details",
  emailMessages: "/admin/notifications/email",
  superAdmins: "/admin/access/super-admins",
  users: "/admin/access/users",
  roles: "/admin/access/roles",
  permissions: "/admin/access/permissions",
  auditLog: "/admin/access/audit",
  social: "/admin/website/social",
  legal: "/admin/website/legal",
  settings: "/admin/settings",
  profile: "/admin/profile",
};

const sectionPermissions: Partial<Record<AdminSection, AdminPermission[]>> = {
  membershipRequests: ["membership.application.view"],
  members: ["membership.member.edit"],
  renewals: ["membership.renewal.view"],
  membershipForm: ["membership.form.manage"],
  membershipId: ["membership.id.configure"],
  passwordResets: ["access.account_change.review", "access.password_reset.review"],
  programs: ["content.program.view"],
  publications: ["content.library.view"],
  insights: ["content.insight.view"],
  partners: ["website.settings.edit"],
  contactEnquiries: ["contact.enquiry.view"],
  contact: ["contact.details.edit"],
  emailMessages: ["notifications.email.view"],
  social: ["website.social.edit"],
  legal: ["website.legal.edit"],
  settings: ["website.settings.edit"],
};

export const sectionForAdminPath = (pathname: string): AdminSection => {
  const match = (Object.entries(adminSectionPaths) as Array<[AdminSection, string]>)
    .find(([, path]) => pathname === path || pathname.startsWith(`${path}/`));
  return match?.[0] ?? "membershipRequests";
};

export const canOpenAdminSection = (
  section: AdminSection,
  permissions: AdminPermission[],
  isSuperAdmin: boolean,
) => {
  if (isSuperAdmin || section === "profile") return true;
  const required = sectionPermissions[section] ?? [];
  return required.some((permission) => permissions.includes(permission));
};

const placementPermission: Record<"publications" | "insights", AdminPermission> = {
  publications: "content.library.manage_placement",
  insights: "content.insight.manage_placement",
};

export const canManageAdminContentPlacement = (
  scope: keyof typeof placementPermission,
  permissions: AdminPermission[],
  isSuperAdmin: boolean,
) => isSuperAdmin || permissions.includes(placementPermission[scope]);

export const firstAdminPath = (permissions: AdminPermission[], isSuperAdmin: boolean) => {
  const section = (Object.keys(adminSectionPaths) as AdminSection[])
    .find((candidate) => canOpenAdminSection(candidate, permissions, isSuperAdmin));
  return adminSectionPaths[section ?? "profile"];
};
