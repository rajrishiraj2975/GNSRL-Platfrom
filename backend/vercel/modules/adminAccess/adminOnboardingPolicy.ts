export type AdminRoleAssignmentAction =
  | "unchanged"
  | "invitation_required"
  | "access_changed"
  | "access_revoked";

export interface AdminRoleAssignmentState {
  readonly currentRoleIds: readonly number[];
  readonly nextRoleIds: readonly number[];
  readonly isActive: boolean;
  readonly forcePasswordChange: boolean;
  readonly invitationStatus: "pending" | "active" | "revoked";
  readonly resendInvitation?: boolean;
}

const normalizedIds = (values: readonly number[]) => [...new Set(values)].sort((left, right) => left - right);

export const decideAdminRoleAssignment = (state: AdminRoleAssignmentState): AdminRoleAssignmentAction => {
  const current = normalizedIds(state.currentRoleIds);
  const next = normalizedIds(state.nextRoleIds);
  const same = current.length === next.length && current.every((id, index) => id === next[index]);

  if (!next.length) return current.length ? "access_revoked" : "unchanged";
  if (state.resendInvitation) return "invitation_required";
  if (same) return "unchanged";
  if (
    !current.length
    || !state.isActive
    || state.forcePasswordChange
    || state.invitationStatus !== "active"
  ) return "invitation_required";
  return "access_changed";
};

export const passwordSetupRules =
  "At least 8 characters, including 1 uppercase letter, 1 special character, and 4 digits";

export const invitationExpiryHours = (value: unknown) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 168 ? parsed : 24;
};
