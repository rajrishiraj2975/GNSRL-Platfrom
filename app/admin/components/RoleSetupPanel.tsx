"use client";

import { Eye, Pencil, Trash2 } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { createAdminResource, deleteAdminResource, getAdminResource, updateAdminResource } from "../api";
import type { AdminPermission, ApprovalScope, RoleSetting } from "../types";
import { AdminRequiredLabel } from "./AdminRequiredMark";
import { permissionCatalogue } from "@gnsrl/access-control";

type Props = { token: string; isSuperAdmin: boolean; mode: "roles" | "permissions" };
type PermissionTab = "functions" | "publishing";
type RoleTab = "create" | "list";

const emptyRoleDraft = () => ({ name: "", description: "", max_assignments: 1 });

const publishingActions = [".approve", ".publish", ".manage_placement", ".unpublish", ".delete_restore"];
const permissionOptions = permissionCatalogue.filter((permission) => permission.delegable).map((permission) => ({
  id: permission.code as AdminPermission,
  label: permission.label,
  group: permission.area,
  publishing: publishingActions.some((action) => permission.code.includes(action)),
  prerequisites: permission.prerequisites,
}));

export const RoleSetupPanel = ({ token, isSuperAdmin, mode }: Props) => {
  const [roles, setRoles] = useState<RoleSetting[]>([]);
  const [selectedId, setSelectedId] = useState(0);
  const [permissionTab, setPermissionTab] = useState<PermissionTab>("functions");
  const [roleTab, setRoleTab] = useState<RoleTab>("list");
  const [permissions, setPermissions] = useState<AdminPermission[]>([]);
  const [approvalScopes, setApprovalScopes] = useState<ApprovalScope[]>([]);
  const [roleDraft, setRoleDraft] = useState(emptyRoleDraft);
  const [viewer, setViewer] = useState<RoleSetting | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const load = useCallback(() => getAdminResource<RoleSetting[]>("/admin/roles", token).then((loaded) => { setRoles(loaded); const selected = loaded.find((role) => role.id === selectedId) || loaded[0]; if (selected) { setSelectedId(selected.id); setPermissions(selected.permissions); setApprovalScopes(selected.approval_scopes); } }).catch((error) => setMessage(error.message)), [selectedId, token]);
  useEffect(() => { void load(); }, [load]);
  const selected = useMemo(() => roles.find((role) => role.id === selectedId), [roles, selectedId]);
  const choose = (id: number) => { const role = roles.find((item) => item.id === id); setSelectedId(id); setPermissions(role?.permissions || []); setApprovalScopes(role?.approval_scopes || []); setMessage(""); };
  const edit = (role: RoleSetting) => { setRoleDraft({ name: role.name, description: role.description, max_assignments: role.max_assignments }); setEditingId(role.id); setSelectedId(role.id); setViewer(null); setRoleTab("create"); };
  const createOrUpdate = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const existing = roles.find((role) => role.id === editingId);
      const body = { ...roleDraft, permissions: existing?.permissions || [], approval_scopes: existing?.approval_scopes || [] };
      if (existing) await updateAdminResource(`/admin/roles/${existing.id}`, token, body); else await createAdminResource("/admin/roles", token, body);
      setMessage(existing ? "Role details updated." : "Role created."); setEditingId(null); setRoleDraft(emptyRoleDraft()); setRoleTab("list"); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Role could not be saved"); }
  };
  const savePermissions = async () => {
    if (!selected) return;
    try { await updateAdminResource(`/admin/roles/${selected.id}`, token, { name: selected.name, description: selected.description, max_assignments: selected.max_assignments, permissions, approval_scopes: approvalScopes }); setMessage("Role permissions saved."); await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Permissions could not be saved"); }
  };
  const removeRole = async (role: RoleSetting) => {
    if (!isSuperAdmin) return;
    const assignmentText = role.assigned_count === 1 ? "1 assigned user" : `${role.assigned_count} assigned users`;
    if (!window.confirm(`Delete ${role.name}? This will remove the role from ${assignmentText}.`)) return;
    try {
      await deleteAdminResource(`/admin/roles/${role.id}`, token);
      if (selectedId === role.id) setSelectedId(0);
      if (editingId === role.id) { setEditingId(null); setRoleDraft(emptyRoleDraft()); }
      if (viewer?.id === role.id) setViewer(null);
      setMessage(`${role.name} deleted.`);
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Role could not be deleted"); }
  };

  if (mode === "roles") return <section className="adminPanel roleManagementPanel">
    <div className="adminPanelHeading"><div><span>ACCESS CONTROL</span><h1>Roles</h1></div><p>Create named roles, set their assignment limit and inspect the controls already granted.</p></div>
    <div className="adminSubTabs"><button className={roleTab === "create" ? "active" : ""} onClick={() => { setRoleTab("create"); setEditingId(null); setRoleDraft(emptyRoleDraft()); setViewer(null); }} type="button">New Role</button><button className={roleTab === "list" ? "active" : ""} onClick={() => { setRoleTab("list"); setEditingId(null); setViewer(null); }} type="button">Roles</button></div>
    {roleTab === "create" ? <form className="adminSettingsForm compactRoleForm" onSubmit={createOrUpdate}><h2>{editingId ? "Edit Role" : "New Role"}</h2><label><AdminRequiredLabel>Role Name</AdminRequiredLabel><input disabled={!isSuperAdmin} required value={roleDraft.name} onChange={(event) => setRoleDraft({ ...roleDraft, name: event.target.value })} /></label><label>Description<textarea disabled={!isSuperAdmin} rows={3} value={roleDraft.description} onChange={(event) => setRoleDraft({ ...roleDraft, description: event.target.value })} /></label><label><AdminRequiredLabel>Role Assignment Limit</AdminRequiredLabel><input disabled={!isSuperAdmin} min={editingId ? 0 : 1} required type="number" value={roleDraft.max_assignments} onChange={(event) => { const minimum = editingId ? 0 : 1; setRoleDraft({ ...roleDraft, max_assignments: Math.max(minimum, Number(event.target.value) || minimum) }); }} /><small>New roles start with one assignment. Increase this limit only when needed.</small></label><button disabled={!isSuperAdmin} type="submit">Save Role</button></form> : <div className="roleListTable adminDataTable"><div className="adminDataHeader"><span>Role</span><span>Description</span><span>Assigned</span><span>Limit</span><span>Access</span><span>Actions</span></div>{roles.map((role) => <article key={role.id}><strong>{role.name}<small>{role.is_system ? "System role" : "Custom role"}</small></strong><span>{role.description}</span><span>{role.assigned_count}</span><span>{role.max_assignments || "Unlimited"}</span><i>{role.permissions.length} functions</i><div className="adminRowActions"><button aria-label={`View ${role.name}`} onClick={() => setViewer(role)} type="button"><Eye /></button><button aria-label={`Edit ${role.name}`} disabled={!isSuperAdmin} onClick={() => edit(role)} type="button"><Pencil /></button><button aria-label={`Delete ${role.name}`} className="dangerIconButton" disabled={!isSuperAdmin} onClick={() => void removeRole(role)} type="button"><Trash2 /></button></div></article>)}</div>}
    {viewer ? <div className="adminRecordViewer"><header><div><small>ROLE DETAILS</small><h2>{viewer.name}</h2></div><button className="secondary" onClick={() => edit(viewer)} type="button"><Pencil />Edit</button></header><p>{viewer.description}</p><div className="roleDetailSummary"><span>{viewer.assigned_count} assigned</span><span>{viewer.max_assignments || "Unlimited"} limit</span><span>{viewer.permissions.length} functions</span><span>{viewer.approval_scopes.length} approvals</span></div><div className="rolePermissionBadges">{viewer.permissions.map((permission) => <small key={permission}>{permission}</small>)}</div></div> : null}
    {message ? <div className="adminNotice">{message}</div> : null}
  </section>;

  return <section className="adminPanel permissionsPanel">
    <div className="adminPanelHeading"><div><span>ACCESS CONTROL</span><h1>Permissions</h1></div><p>Build roles from stable business permissions. Protected Super Admin controls cannot be delegated through a role.</p></div>
    <div className="adminSubTabs"><button className={permissionTab === "functions" ? "active" : ""} onClick={() => setPermissionTab("functions")} type="button">Functions</button><button className={permissionTab === "publishing" ? "active" : ""} onClick={() => setPermissionTab("publishing")} type="button">Publishing</button></div>
    <div className="rolePermissionWorkspace"><div className="roleSelector"><label>Configure role<select onChange={(event) => choose(Number(event.target.value))} value={selectedId}>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label><p>{selected?.description}</p></div><div className="permissionSwitchGrid">{permissionOptions.filter((option) => option.publishing === (permissionTab === "publishing")).map((option) => <label className="permissionSwitch" key={option.id}><span><small>{option.group}</small>{option.label}{option.prerequisites.length ? <em>Requires {option.prerequisites.join(", ")}</em> : null}</span><input checked={permissions.includes(option.id)} disabled={!isSuperAdmin} onChange={() => setPermissions((current) => current.includes(option.id) ? current.filter((item) => item !== option.id) : [...current, option.id])} type="checkbox" /></label>)}</div><div className="rolePermissionActions"><button disabled={!isSuperAdmin} onClick={() => void savePermissions()} type="button">Save Permissions</button></div></div>
    {message ? <div className="adminNotice">{message}</div> : null}
  </section>;
};
