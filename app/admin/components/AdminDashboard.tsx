"use client";

import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { getAdminResource } from "../api";
import { adminSectionPaths, canManageAdminContentPlacement, canOpenAdminSection, firstAdminPath, sectionForAdminPath } from "../navigation";
import type { AdminNotificationSummary, AdminPermission, AdminSection, AdminUiSettings, AdminUserSetting } from "../types";
import { AdminPanelLoading } from "./AdminPanelLoading";
import { AdminSidebar } from "./AdminSidebar";
import { AdminTopbar } from "./AdminTopbar";

const EmailMessagesPanel = dynamic(() => import("./EmailMessagesPanel").then((module) => module.EmailMessagesPanel), { loading: AdminPanelLoading });
const AuditLogPanel = dynamic(() => import("./AuditLogPanel").then((module) => module.AuditLogPanel), { loading: AdminPanelLoading });
const AdminUiSettingsPanel = dynamic(() => import("./AdminUiSettingsPanel").then((module) => module.AdminUiSettingsPanel), { loading: AdminPanelLoading });
const ContactSettingsPanel = dynamic(() => import("./ContactSettingsPanel").then((module) => module.ContactSettingsPanel), { loading: AdminPanelLoading });
const ContactEnquiriesPanel = dynamic(() => import("./ContactEnquiriesPanel").then((module) => module.ContactEnquiriesPanel), { loading: AdminPanelLoading });
const ContentManagerPanel = dynamic(() => import("./ContentManagerPanel").then((module) => module.ContentManagerPanel), { loading: AdminPanelLoading });
const InsightsManagerPanel = dynamic(() => import("./InsightsManagerPanel").then((module) => module.InsightsManagerPanel), { loading: AdminPanelLoading });
const LegalSettingsPanel = dynamic(() => import("./LegalSettingsPanel").then((module) => module.LegalSettingsPanel), { loading: AdminPanelLoading });
const MembersPanel = dynamic(() => import("./MembersPanel").then((module) => module.MembersPanel), { loading: AdminPanelLoading });
const MembershipIdPanel = dynamic(() => import("./MembershipIdPanel").then((module) => module.MembershipIdPanel), { loading: AdminPanelLoading });
const PasswordResetsPanel = dynamic(() => import("./PasswordResetsPanel").then((module) => module.PasswordResetsPanel), { loading: AdminPanelLoading });
const MembershipFormBuilderPanel = dynamic(() => import("./MembershipFormBuilderPanel").then((module) => module.MembershipFormBuilderPanel), { loading: AdminPanelLoading });
const MembershipRequestsPanel = dynamic(() => import("./MembershipRequestsPanel").then((module) => module.MembershipRequestsPanel), { loading: AdminPanelLoading });
const RenewalsPanel = dynamic(() => import("./RenewalsPanel").then((module) => module.RenewalsPanel), { loading: AdminPanelLoading });
const PartnershipSettingsPanel = dynamic(() => import("./PartnershipSettingsPanel").then((module) => module.PartnershipSettingsPanel), { loading: AdminPanelLoading });
const RoleAssignPanel = dynamic(() => import("./RoleAssignPanel").then((module) => module.RoleAssignPanel), { loading: AdminPanelLoading });
const RoleSetupPanel = dynamic(() => import("./RoleSetupPanel").then((module) => module.RoleSetupPanel), { loading: AdminPanelLoading });
const SocialSettingsPanel = dynamic(() => import("./SocialSettingsPanel").then((module) => module.SocialSettingsPanel), { loading: AdminPanelLoading });
const SuperAdminPanel = dynamic(() => import("./SuperAdminPanel").then((module) => module.SuperAdminPanel), { loading: AdminPanelLoading });
const UserProfilePanel = dynamic(() => import("./UserProfilePanel").then((module) => module.UserProfilePanel), { loading: AdminPanelLoading });

type AdminDashboardProps = { token: string; onLogout: () => void };

const emptyNotifications: AdminNotificationSummary = { total: 0, items: [] };
const defaultSettings: AdminUiSettings = { password_reveal_seconds: 2, density: "compact", notifications_enabled: true };
const approvalPermission: Record<"programs" | "publications" | "insights", AdminPermission> = {
  programs: "content.program.approve",
  publications: "content.library.approve",
  insights: "content.insight.approve",
};

export const AdminDashboard = ({ token, onLogout }: AdminDashboardProps) => {
  const pathname = usePathname();
  const router = useRouter();
  const activeSection = sectionForAdminPath(pathname);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [currentUser, setCurrentUser] = useState<AdminUserSetting | null>(null);
  const [notifications, setNotifications] = useState(emptyNotifications);
  const [settings, setSettings] = useState(defaultSettings);

  const refreshNotifications = useCallback(() => {
    if (!settings.notifications_enabled) {
      setNotifications(emptyNotifications);
      return;
    }
    void getAdminResource<AdminNotificationSummary>("/admin/notifications", token).then(setNotifications).catch(() => setNotifications(emptyNotifications));
  }, [settings.notifications_enabled, token]);

  useEffect(() => {
    Promise.all([
      getAdminResource<AdminUserSetting>("/admin/me", token),
      getAdminResource<AdminUiSettings>("/admin/ui-settings", token).catch(() => defaultSettings),
    ]).then(([user, loadedSettings]) => {
      setCurrentUser(user);
      setSettings(loadedSettings);
      if (!canOpenAdminSection(activeSection, user.permissions, user.is_super_admin)) {
        router.replace(firstAdminPath(user.permissions, user.is_super_admin));
      }
    });
  }, [activeSection, router, token]);

  useEffect(() => {
    let active = true;
    if (!settings.notifications_enabled) return () => { active = false; };
    void getAdminResource<AdminNotificationSummary>("/admin/notifications", token)
      .then((loaded) => { if (active) setNotifications(loaded); })
      .catch(() => { if (active) setNotifications(emptyNotifications); });
    return () => { active = false; };
  }, [settings.notifications_enabled, token]);

  const canApprove = (scope: "programs" | "publications" | "insights") => Boolean(
    currentUser?.is_super_admin || currentUser?.permissions.includes(approvalPermission[scope]),
  );
  const canManagePlacement = (scope: "publications" | "insights") => canManageAdminContentPlacement(
    scope,
    currentUser?.permissions ?? [],
    Boolean(currentUser?.is_super_admin),
  );

  const selectSection = (section: AdminSection) => router.push(adminSectionPaths[section]);

  return (
    <main className={`adminLayout ${isSidebarCollapsed ? "sidebarCollapsed" : ""} adminDensity-${settings.density}`}>
      <AdminSidebar activeSection={activeSection} isCollapsed={isSidebarCollapsed} isSuperAdmin={Boolean(currentUser?.is_super_admin)} onCollapse={() => setIsSidebarCollapsed((current) => !current)} permissions={currentUser?.permissions ?? []} />
      <div className="adminMainPane">
        <AdminTopbar currentUser={currentUser} notifications={notifications} onLogout={onLogout} onRefreshNotifications={refreshNotifications} onSelect={selectSection} />
        <div className="adminWorkspace">
          {currentUser?.is_super_admin && currentUser.force_password_change ? <div className="adminError"><strong>Password change required.</strong> Replace the temporary password before continuing. <button onClick={() => router.push("/admin/access/super-admins")} type="button">Change now</button></div> : null}
          {activeSection === "membershipRequests" && <MembershipRequestsPanel isSuperAdmin={Boolean(currentUser?.is_super_admin)} token={token} />}
          {activeSection === "members" && <MembersPanel isSuperAdmin={Boolean(currentUser?.is_super_admin)} permissions={currentUser?.permissions ?? []} token={token} />}
          {activeSection === "renewals" && <RenewalsPanel token={token} />}
          {activeSection === "membershipForm" && <MembershipFormBuilderPanel token={token} />}
          {activeSection === "membershipId" && <MembershipIdPanel token={token} />}
          {activeSection === "passwordResets" && <PasswordResetsPanel onChanged={refreshNotifications} token={token} />}
          {activeSection === "emailMessages" && <EmailMessagesPanel isSuperAdmin={Boolean(currentUser?.is_super_admin)} permissions={currentUser?.permissions ?? []} token={token} />}
          {activeSection === "superAdmins" && currentUser?.is_super_admin && <SuperAdminPanel onSessionEnded={onLogout} passwordRevealSeconds={settings.password_reveal_seconds} token={token} />}
          {activeSection === "users" && currentUser?.is_super_admin && <RoleAssignPanel token={token} />}
          {activeSection === "roles" && currentUser?.is_super_admin && <RoleSetupPanel isSuperAdmin mode="roles" token={token} />}
          {activeSection === "permissions" && currentUser?.is_super_admin && <RoleSetupPanel isSuperAdmin mode="permissions" token={token} />}
          {activeSection === "auditLog" && currentUser?.is_super_admin && <AuditLogPanel token={token} />}
          {activeSection === "settings" && <AdminUiSettingsPanel onSettingsChange={setSettings} token={token} />}
          {activeSection === "profile" && <UserProfilePanel onUserChange={setCurrentUser} settings={settings} token={token} />}
          {activeSection === "contact" && <ContactSettingsPanel isSuperAdmin={Boolean(currentUser?.is_super_admin)} permissions={currentUser?.permissions ?? []} token={token} />}
          {activeSection === "contactEnquiries" && <ContactEnquiriesPanel token={token} />}
          {activeSection === "legal" && <LegalSettingsPanel token={token} />}
          {activeSection === "social" && <SocialSettingsPanel token={token} />}
          {activeSection === "programs" && <ContentManagerPanel canApprove={canApprove("programs")} kind="program" token={token} />}
          {activeSection === "publications" && <ContentManagerPanel canApprove={canApprove("publications")} canManagePlacement={canManagePlacement("publications")} kind="publication" token={token} />}
          {activeSection === "insights" && <InsightsManagerPanel canApprove={canApprove("insights")} canManagePlacement={canManagePlacement("insights")} canManageSources={Boolean(currentUser?.is_super_admin || currentUser?.permissions.includes("content.insight.manage_sources"))} token={token} />}
          {activeSection === "partners" && <PartnershipSettingsPanel token={token} />}
        </div>
      </div>
    </main>
  );
};
