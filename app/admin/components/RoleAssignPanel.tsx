"use client";

import { Pencil } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getAdminResource, updateAdminResource } from "../api";
import type { AdminUserSetting, RoleSetting } from "../types";

type Props = { token: string };
type Tab = "members" | "assigned";
const resetWorkspaceScroll = () => window.requestAnimationFrame(() => document.querySelector<HTMLElement>(".adminWorkspace")?.scrollTo({ top: 0 }));

export const RoleAssignPanel = ({ token }: Props) => {
  const [tab, setTab] = useState<Tab>("members");
  const [users, setUsers] = useState<AdminUserSetting[]>([]);
  const [roles, setRoles] = useState<RoleSetting[]>([]);
  const [userId, setUserId] = useState(0);
  const [roleIds, setRoleIds] = useState<number[]>([]);
  const [message, setMessage] = useState("");
  const load = useCallback(() => Promise.all([getAdminResource<AdminUserSetting[]>("/admin/users", token), getAdminResource<RoleSetting[]>("/admin/roles", token)]).then(([loadedUsers, loadedRoles]) => { setUsers(loadedUsers.filter((user) => user.membership_status === "active")); setRoles(loadedRoles); }).catch((error) => setMessage(error.message)), [token]);
  useEffect(() => { void load(); }, [load]);
  const visible = useMemo(() => users.filter((user) => tab === "members" || user.roles.length > 0), [tab, users]);
  const selected = users.find((user) => user.id === userId);
  const select = (user: AdminUserSetting) => { setUserId(user.id); setRoleIds(user.roles.map((role) => role.id)); setMessage(""); resetWorkspaceScroll(); };
  const closeEditor = () => { setUserId(0); resetWorkspaceScroll(); };
  const toggle = (roleId: number) => setRoleIds((current) => current.includes(roleId) ? current.filter((id) => id !== roleId) : [...current, roleId]);
  const save = async () => {
    if (!userId) return;
    try {
      const user = await updateAdminResource<object, AdminUserSetting>(`/admin/users/${userId}/roles`, token, { role_ids: roleIds });
      setUsers((current) => current.map((item) => item.id === user.id ? user : item)); setMessage("Role assignment saved."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Role assignment could not be saved"); }
  };

  return <section className="adminPanel roleAssignmentPanel">
    <div className="adminPanelHeading"><div><span>ACCESS & APPROVALS</span><h1>Users</h1></div><p>Only approved, active GNSRL members can receive roles. New users are never created separately.</p></div>
    <div className="adminSubTabs"><button className={!selected && tab === "members" ? "active" : ""} onClick={() => { setTab("members"); closeEditor(); }} type="button">Members</button><button className={!selected && tab === "assigned" ? "active" : ""} onClick={() => { setTab("assigned"); closeEditor(); }} type="button">Assigned</button>{selected ? <button className="active adminRecordWorkspaceTab" type="button">Edit User<small>{selected.membership_id}</small></button> : null}</div>
    {!selected ? <div className="roleMemberTable adminDataTable">
      <div className="adminDataHeader"><span>Member</span><span>Membership ID</span><span>End Date</span><span>Roles</span><span>Status</span><span>Edit</span></div>
      {visible.map((user) => <article key={user.id}><strong>{user.preferred_name}<small>{user.username}</small></strong><span>{user.membership_id}</span><time>{user.membership_end_date}</time><span>{user.roles.map((role) => role.name).join(", ") || "No roles assigned"}</span><i>{user.role_eligible ? "Active" : "Ineligible"}</i><div className="adminRowActions"><button aria-label={`Edit roles for ${user.preferred_name}`} onClick={() => select(user)} type="button"><Pencil /></button></div></article>)}
      {!visible.length ? <p className="adminEmpty">No members are available in this tab.</p> : null}
    </div> : null}
    {selected ? <div className="roleAssignmentEditor adminRecordViewer"><header><div><small>ROLE ASSIGNMENT</small><h2>{selected.preferred_name}</h2><p>{selected.membership_id} · Active until {selected.membership_end_date}</p></div><button className="secondary" onClick={closeEditor} type="button">Back to Users</button></header><div className="roleChoiceGrid">{roles.map((role) => <label className="permissionSwitch" key={role.id}><span><small>{role.assigned_count}{role.max_assignments ? ` / ${role.max_assignments}` : " / Unlimited"}</small>{role.name}</span><input checked={roleIds.includes(role.id)} onChange={() => toggle(role.id)} type="checkbox" /></label>)}</div><div className="rolePermissionActions"><button onClick={() => void save()} type="button">Save Role Assignment</button></div></div> : null}
    {message ? <div className="adminNotice">{message}</div> : null}
  </section>;
};
