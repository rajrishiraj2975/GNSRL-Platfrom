"use client";

import { Bell, ChevronDown, LogOut, Settings, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AdminNotificationSummary, AdminSection, AdminUserSetting } from "../types";

type AdminTopbarProps = {
  currentUser: AdminUserSetting | null;
  notifications: AdminNotificationSummary;
  onLogout: () => void;
  onRefreshNotifications: () => void;
  onSelect: (section: AdminSection) => void;
};

export const AdminTopbar = ({
  currentUser,
  notifications,
  onLogout,
  onRefreshNotifications,
  onSelect,
}: AdminTopbarProps) => {
  const [openMenu, setOpenMenu] = useState<"notifications" | "account" | null>(null);
  const barRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!barRef.current?.contains(event.target as Node)) setOpenMenu(null);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const chooseSection = (section: AdminSection) => {
    onSelect(section);
    setOpenMenu(null);
  };

  return (
    <header className="adminTopbar" ref={barRef}>
      <div className="adminTopbarContext">
        <strong>Administration</strong>
        <span>GNSRL workspace</span>
      </div>
      <div className="adminTopbarActions">
        <div className="adminTopbarMenu">
          <button
            aria-expanded={openMenu === "notifications"}
            aria-label="Notifications"
            className="adminIconButton"
            onClick={() => {
              setOpenMenu((current) => current === "notifications" ? null : "notifications");
              onRefreshNotifications();
            }}
            type="button"
          >
            <Bell />{notifications.total ? <span className="notificationBadge">{Math.min(99, notifications.total)}</span> : null}
          </button>
          {openMenu === "notifications" ? (
            <div className="adminUtilityPopover notificationPopover">
              <div className="utilityPopoverHeading"><strong>Notifications</strong><span>{notifications.total} open</span></div>
              {notifications.items.length ? notifications.items.map((item) => (
                <button key={item.id} onClick={() => chooseSection(item.section)} type="button">
                  <span>{item.label}<small>{item.detail}</small></span><b>{item.count}</b>
                </button>
              )) : <p>You are all caught up.</p>}
            </div>
          ) : null}
        </div>
        <div className="adminTopbarMenu">
          <button
            aria-expanded={openMenu === "account"}
            className="adminAccountButton"
            onClick={() => setOpenMenu((current) => current === "account" ? null : "account")}
            type="button"
          >
            <UserRound /><span>{currentUser?.preferred_name || "Administrator"}</span><ChevronDown />
          </button>
          {openMenu === "account" ? (
            <div className="adminUtilityPopover accountPopover">
              <div className="accountSummary"><UserRound /><span><strong>{currentUser?.preferred_name || "Administrator"}</strong><small>{currentUser?.is_super_admin ? "Super Admin" : currentUser?.roles.map(({ name }) => name).join(", ") || "GNSRL user"}</small></span></div>
              <button onClick={() => chooseSection("profile")} type="button"><UserRound /><span>My Profile</span></button>
              <button onClick={() => chooseSection("settings")} type="button"><Settings /><span>Settings</span></button>
              <button className="utilityLogout" onClick={onLogout} type="button"><LogOut /><span>Log out</span></button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
};
