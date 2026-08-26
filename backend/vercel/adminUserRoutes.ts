import { randomBytes } from "node:crypto";
import { execute, firstRow, rows } from "./database";
import {
  ApiError,
  emailValue,
  json,
  optionalString,
  readJson,
  requiredString,
} from "./http";
import { authorizePermission, hashPassword } from "./security";
import { roleView, userView } from "./serializers";
import { validateRolePermissions } from "@gnsrl/access-control";
import { assignAdminRolesWithOnboarding } from "./modules/adminAccess/adminOnboardingService";

const stringList = (value: unknown) => Array.isArray(value) ? [...new Set(value.map(String).filter(Boolean))] : [];

const validatedPermissions = (value: unknown) => {
  const result = validateRolePermissions(stringList(value));
  if (!result.valid) throw new ApiError(422, result.issues.map((issue) => issue.message).join("; "));
  return [...result.permissions];
};

export const handleAdminUserRoutes = async (request: Request, path: string) => {
  if (request.method === "GET" && path === "admin/users") {
    await authorizePermission(request, "access.role.assign");
    const users = await rows("SELECT * FROM admin_users ORDER BY full_name, username");
    return json(await Promise.all(users.map(userView)));
  }

  if (request.method === "POST" && path === "admin/users") {
    await authorizePermission(request, "access.role.assign");
    const body = await readJson(request);
    const username = emailValue(body.username);
    const fullName = requiredString(body.full_name, "Full name", 2, 180);
    const existingUser = await firstRow("SELECT * FROM admin_users WHERE username = ?", [username]);
    if (existingUser) throw new ApiError(409, "An Admin account already exists for this member");
    if (!await firstRow(
      "SELECT id FROM members WHERE LOWER(email) = LOWER(?) AND is_deleted = 0 AND is_active = 1 AND end_date >= date('now')",
      [username],
    )) throw new ApiError(409, "Admin access can be prepared only for an approved active GNSRL member");
    const inaccessibleSecret = randomBytes(48).toString("base64url");
    const result = await execute(
      `INSERT INTO admin_users(
        username, full_name, password_hash, is_active, force_password_change, invitation_status
      ) VALUES (?, ?, ?, 0, 0, 'revoked')`,
      [username, fullName, hashPassword(inaccessibleSecret)],
    );
    const user = await firstRow("SELECT * FROM admin_users WHERE id = ?", [Number(result.lastInsertRowid)]);
    return json(await userView(user!), 201);
  }

  const roleAssignment = path.match(/^admin\/users\/(\d+)\/roles$/);
  if (request.method === "PUT" && roleAssignment) {
    const current = await authorizePermission(request, "access.role.assign");
    const userId = Number(roleAssignment[1]);
    const user = await firstRow("SELECT * FROM admin_users WHERE id = ?", [userId]);
    if (!user) throw new ApiError(404, "User not found");
    const body = await readJson(request);
    if (!Array.isArray(body.role_ids) || !body.role_ids.every(Number.isInteger)) {
      throw new ApiError(422, "Role IDs are invalid");
    }
    const roleIds = [...new Set(body.role_ids as number[])];
    if (roleIds.length) {
      const placeholders = roleIds.map(() => "?").join(", ");
      const existing = await rows(`SELECT id FROM roles WHERE id IN (${placeholders}) AND is_deleted = 0`, roleIds);
      if (existing.length !== roleIds.length) throw new ApiError(400, "One or more roles do not exist");
    }
    const selectedRoles = roleIds.length ? await rows(`SELECT roles.*, (SELECT COUNT(*) FROM user_roles WHERE user_roles.role_id = roles.id) AS assigned_count FROM roles WHERE id IN (${roleIds.map(() => "?").join(", ")}) AND is_deleted = 0`, roleIds) : [];
    const profile = await userView(user);
    if (roleIds.length && !profile.role_eligible) throw new ApiError(409, "Roles can only be assigned to an approved active GNSRL member");
    const currentRoleIds = new Set((await rows("SELECT role_id FROM user_roles WHERE user_id = ?", [userId])).map((row) => Number(row.role_id)));
    for (const role of selectedRoles) {
      const limit = Number(role.max_assignments ?? 0);
      if (limit > 0 && !currentRoleIds.has(Number(role.id)) && Number(role.assigned_count ?? 0) >= limit) throw new ApiError(409, "Role Limit Exhausted");
    }
    const onboarding = await assignAdminRolesWithOnboarding({
      request,
      actor: current,
      targetUserId: userId,
      roleIds,
      resendInvitation: body.resend_invitation === true,
      publicSiteUrl: new URL(request.url).origin,
    });
    return json({
      ...await userView((await firstRow("SELECT * FROM admin_users WHERE id = ?", [userId]))!),
      onboarding,
    });
  }

  if (request.method === "GET" && path === "admin/roles") {
    await authorizePermission(request, "access.role.manage");
    return json((await rows("SELECT roles.*, (SELECT COUNT(*) FROM user_roles WHERE user_roles.role_id = roles.id) AS assigned_count FROM roles WHERE is_deleted = 0 ORDER BY name")).map(roleView));
  }

  if (request.method === "POST" && path === "admin/roles") {
    await authorizePermission(request, "access.role.manage");
    const body = await readJson(request);
    const name = requiredString(body.name, "Role name", 2, 80);
    const description = optionalString(body.description, 240);
    const permissions = validatedPermissions(body.permissions);
    const approvalScopes = stringList(body.approval_scopes);
    const maxAssignments = Math.max(1, Math.min(10_000, Number(body.max_assignments ?? 1) || 1));
    const existingRole = await firstRow("SELECT * FROM roles WHERE name = ?", [name]);
    if (existingRole && !Boolean(Number(existingRole.is_deleted ?? 0))) {
      throw new ApiError(409, "Role name already exists");
    }
    let roleId: number;
    if (existingRole) {
      roleId = Number(existingRole.id);
      await execute(
        "UPDATE roles SET description = ?, permissions_json = ?, approval_scopes_json = ?, max_assignments = ?, is_deleted = 0 WHERE id = ?",
        [description, JSON.stringify(permissions), JSON.stringify(approvalScopes), maxAssignments, roleId],
      );
    } else {
      const result = await execute(
        "INSERT INTO roles(name, description, is_system, is_deleted, permissions_json, approval_scopes_json, max_assignments) VALUES (?, ?, 0, 0, ?, ?, ?)",
        [name, description, JSON.stringify(permissions), JSON.stringify(approvalScopes), maxAssignments],
      );
      roleId = Number(result.lastInsertRowid);
    }
    const role = await firstRow("SELECT roles.*, 0 AS assigned_count FROM roles WHERE id = ?", [roleId]);
    return json(roleView(role!), 201);
  }

  const roleUpdate = path.match(/^admin\/roles\/(\d+)$/);
  if (request.method === "PUT" && roleUpdate) {
    await authorizePermission(request, "access.role.manage");
    const id = Number(roleUpdate[1]);
    if (!await firstRow("SELECT id FROM roles WHERE id = ? AND is_deleted = 0", [id])) throw new ApiError(404, "Role not found");
    const body = await readJson(request);
    const name = requiredString(body.name, "Role name", 2, 80);
    const description = optionalString(body.description, 240);
    const maxAssignments = Math.max(0, Math.min(10_000, Number(body.max_assignments ?? 0) || 0));
    const duplicate = await firstRow("SELECT id FROM roles WHERE name = ? AND id != ?", [name, id]);
    if (duplicate) throw new ApiError(409, "Role name already exists");
    await execute("UPDATE roles SET name = ?, description = ?, permissions_json = ?, approval_scopes_json = ?, max_assignments = ? WHERE id = ?", [name, description, JSON.stringify(validatedPermissions(body.permissions)), JSON.stringify(stringList(body.approval_scopes)), maxAssignments, id]);
    return json(roleView((await firstRow("SELECT roles.*, (SELECT COUNT(*) FROM user_roles WHERE user_roles.role_id = roles.id) AS assigned_count FROM roles WHERE id = ?", [id]))!));
  }

  if (request.method === "DELETE" && roleUpdate) {
    await authorizePermission(request, "access.role.manage");
    const id = Number(roleUpdate[1]);
    const role = await firstRow("SELECT id, name, is_system FROM roles WHERE id = ? AND is_deleted = 0", [id]);
    if (!role) throw new ApiError(404, "Role not found");
    if (Boolean(Number(role.is_system))) throw new ApiError(409, "System roles cannot be deleted");
    const assigned = await firstRow("SELECT COUNT(*) AS count FROM user_roles WHERE role_id = ?", [id]);
    if (Number(assigned?.count ?? 0) > 0) {
      throw new ApiError(409, "Reassign or remove this role from every Admin user before deleting it");
    }
    await execute("UPDATE roles SET is_deleted = 1 WHERE id = ?", [id]);
    return json({ status: "deleted", id, removed_assignments: 0 });
  }

  return undefined;
};
