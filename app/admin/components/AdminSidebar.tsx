"use client";

import {
  BadgeCheck,
  BookOpenText,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Contact,
  ClipboardList,
  FileCheck2,
  FolderKanban,
  Handshake,
  Inbox,
  KeyRound,
  Newspaper,
  Mail,
  Scale,
  ScrollText,
  Share2,
  ShieldCheck,
  ShieldPlus,
  UserCog,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { AdminPermission, AdminSection } from "../types";
import { adminSectionPaths, canOpenAdminSection } from "../navigation";
import { LoadingImage } from "../../components/LoadingImage";

type AdminSidebarProps = {
  activeSection: AdminSection;
  isCollapsed: boolean;
  onCollapse: () => void;
  permissions: AdminPermission[];
  isSuperAdmin: boolean;
};

type NavigationItem = { id: AdminSection; label: string; icon: LucideIcon };
type NavigationGroup = { id: string; label: string; items: NavigationItem[] };

const groups: NavigationGroup[] = [
  {
    id: "membership",
    label: "Membership",
    items: [
      { id: "membershipRequests", label: "Applications", icon: FileCheck2 },
      { id: "members", label: "Members", icon: Users },
      { id: "renewals", label: "Renewals", icon: BadgeCheck },
      { id: "membershipForm", label: "Form", icon: ClipboardList },
      { id: "membershipId", label: "Member IDs", icon: BadgeCheck },
      { id: "passwordResets", label: "Approvals", icon: KeyRound },
    ],
  },
  {
    id: "content",
    label: "Content",
    items: [
      { id: "programs", label: "Programs", icon: FolderKanban },
      { id: "publications", label: "Library", icon: BookOpenText },
      { id: "insights", label: "Insights", icon: Newspaper },
      { id: "partners", label: "Partners", icon: Handshake },
    ],
  },
  {
    id: "contact",
    label: "Contact",
    items: [
      { id: "contactEnquiries", label: "Enquiries", icon: Inbox },
      { id: "contact", label: "Details", icon: Contact },
      { id: "emailMessages", label: "E-mail", icon: Mail },
    ],
  },
  {
    id: "access",
    label: "Access",
    items: [
      { id: "superAdmins", label: "Super Admins", icon: ShieldCheck },
      { id: "users", label: "Users", icon: UserPlus },
      { id: "roles", label: "Roles", icon: UserCog },
      { id: "permissions", label: "Permissions", icon: ShieldPlus },
      { id: "auditLog", label: "Audit Log", icon: ScrollText },
    ],
  },
  {
    id: "website",
    label: "Website",
    items: [
      { id: "social", label: "Social", icon: Share2 },
      { id: "legal", label: "Legal", icon: Scale },
    ],
  },
];

export const AdminSidebar = ({
  activeSection,
  isCollapsed,
  onCollapse,
  permissions,
  isSuperAdmin,
}: AdminSidebarProps) => {
  const visibleGroups = useMemo(() => groups
    .filter((group) => isSuperAdmin || group.id !== "access")
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canOpenAdminSection(item.id, permissions, isSuperAdmin)),
    }))
    .filter((group) => group.items.length), [isSuperAdmin, permissions]);
  const activeGroup = visibleGroups.find((group) => group.items.some(({ id }) => id === activeSection))?.id;
  const [openGroups, setOpenGroups] = useState<string[]>([activeGroup || "membership"]);

  // Navigation selection is the source of truth for the single expanded group.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (activeGroup) setOpenGroups([activeGroup]); }, [activeGroup]);

  const toggleGroup = (groupId: string) => {
    setOpenGroups((current) => current.includes(groupId) ? [] : [groupId]);
  };

  return (
    <aside className={isCollapsed ? "adminSidebar collapsed" : "adminSidebar"}>
      <Link href="/" className="adminBrand">
        <LoadingImage priority src="/images/shared/brand/gnsrl-primary-logo.png" alt="" />
        <span>GNSRL<br /><small>Admin Panel</small></span>
      </Link>
      <button
        aria-label={isCollapsed ? "Expand navigation" : "Minimize navigation"}
        className="sidebarCollapse"
        onClick={onCollapse}
        title={isCollapsed ? "Expand navigation" : "Minimize navigation"}
        type="button"
      >
        {isCollapsed ? <ChevronRight /> : <ChevronLeft />}
      </button>
      <nav aria-label="Administration">
        {visibleGroups.map((group) => {
          const isOpen = openGroups.includes(group.id) || group.id === activeGroup;
          return (
            <div className="adminNavGroup" key={group.id}>
              {!isCollapsed ? (
                <button className="adminNavGroupButton" onClick={() => toggleGroup(group.id)} type="button">
                  <span>{group.label}</span><ChevronDown className={isOpen ? "open" : ""} />
                </button>
              ) : null}
              <div className={isCollapsed || isOpen ? "adminNavGroupItems open" : "adminNavGroupItems"}>
                {group.items.map(({ id, label, icon: Icon }) => (
                  <Link
                    aria-current={activeSection === id ? "page" : undefined}
                    className={activeSection === id ? "active" : ""}
                    href={adminSectionPaths[id]}
                    key={id}
                    onClick={() => { if (!openGroups.includes(group.id)) setOpenGroups([group.id]); }}
                    title={label}
                  >
                    <Icon aria-hidden="true" /><span>{label}</span>
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </nav>
    </aside>
  );
};
