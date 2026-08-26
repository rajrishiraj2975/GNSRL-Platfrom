import type { Client } from "@libsql/client/web";
import {
  isPermissionCode,
  permissionCatalogue,
  permissionDefinition,
  type PermissionCode,
} from "@gnsrl/access-control";

const parsePermissions = (value: unknown) => {
  try {
    const parsed = JSON.parse(String(value ?? "[]"));
    return Array.isArray(parsed) ? parsed.map(String).filter(isPermissionCode) : [];
  } catch {
    return [];
  }
};

const membershipApproverAdditions: readonly PermissionCode[] = [
  "membership.profile.manage_visibility",
  "membership.profile.approve",
  "access.password_reset.review",
];

export const backfillPermissionPrerequisites = async (client: Client) => {
  const roleRows = (await client.execute("SELECT id, name, permissions_json FROM roles")).rows;
  const delegableCodes = permissionCatalogue.filter(({ delegable }) => delegable).map(({ code }) => code);
  for (const role of roleRows) {
    const existing = parsePermissions(role.permissions_json);
    const next = new Set<PermissionCode>(existing);
    const addWithPrerequisites = (permission: PermissionCode) => {
      next.add(permission);
      for (const prerequisite of permissionDefinition(permission).prerequisites) {
        addWithPrerequisites(prerequisite);
      }
    };
    for (const permission of existing) addWithPrerequisites(permission);
    const roleName = String(role.name ?? "");
    if (roleName === "Admin" || roleName === "Master Admin") {
      for (const permission of delegableCodes) addWithPrerequisites(permission);
    }
    if (roleName === "Membership Approver") {
      for (const permission of membershipApproverAdditions) addWithPrerequisites(permission);
    }
    await client.execute({
      sql: "UPDATE roles SET permissions_json = ? WHERE id = ?",
      args: [JSON.stringify(permissionCatalogue.map(({ code }) => code).filter((code) => next.has(code))), Number(role.id)],
    });
  }
};
