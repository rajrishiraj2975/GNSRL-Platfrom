export type AdminUserId = number | string;

export interface SuperAdminRegistry {
  primaryUserId: AdminUserId;
  secondaryUserId: AdminUserId | null;
}

export type SuperAdminRegistryIssueCode =
  | "PRIMARY_REQUIRED"
  | "SLOTS_MUST_BE_DISTINCT";

export interface SuperAdminRegistryIssue {
  code: SuperAdminRegistryIssueCode;
  message: string;
}

const sameUser = (left: AdminUserId, right: AdminUserId) => String(left) === String(right);

export function validateSuperAdminRegistry(registry: SuperAdminRegistry): readonly SuperAdminRegistryIssue[] {
  const issues: SuperAdminRegistryIssue[] = [];
  if (String(registry.primaryUserId).trim() === "") {
    issues.push({ code: "PRIMARY_REQUIRED", message: "The protected Primary Super Admin slot must be bound to an internal user ID" });
  }
  if (registry.secondaryUserId !== null && sameUser(registry.primaryUserId, registry.secondaryUserId)) {
    issues.push({ code: "SLOTS_MUST_BE_DISTINCT", message: "One user cannot occupy both Super Admin slots" });
  }
  return issues;
}

export interface SuperAdminCandidate {
  userId: AdminUserId;
  membershipApproved: boolean;
  membershipStatus: "active" | "deactivated" | "expired" | "deleted";
  primaryEmailVerified: boolean;
}

export type SuperAdminMutation =
  | { kind: "appoint"; candidate: SuperAdminCandidate }
  | { kind: "revoke"; targetUserId: AdminUserId }
  | { kind: "replace"; targetUserId: AdminUserId; candidate: SuperAdminCandidate };

export interface SuperAdminMutationRequest {
  actorUserId: AdminUserId;
  recentAuthentication: boolean;
  registry: SuperAdminRegistry;
  mutation: SuperAdminMutation;
}

export type SuperAdminMutationDenialCode =
  | SuperAdminRegistryIssueCode
  | "PRIMARY_ONLY"
  | "RECENT_AUTHENTICATION_REQUIRED"
  | "SECONDARY_SLOT_OCCUPIED"
  | "SECONDARY_SLOT_EMPTY"
  | "SECONDARY_TARGET_MISMATCH"
  | "CANDIDATE_IS_PRIMARY"
  | "CANDIDATE_IS_CURRENT_SECONDARY"
  | "CANDIDATE_NOT_APPROVED"
  | "CANDIDATE_NOT_ACTIVE"
  | "CANDIDATE_EMAIL_NOT_VERIFIED";

export type SuperAdminMutationDecision =
  | {
      allowed: true;
      nextRegistry: SuperAdminRegistry;
      sessionUserIdsToEnd: readonly AdminUserId[];
    }
  | {
      allowed: false;
      code: SuperAdminMutationDenialCode;
      message: string;
      nextRegistry: SuperAdminRegistry;
    };

const deny = (
  registry: SuperAdminRegistry,
  code: SuperAdminMutationDenialCode,
  message: string,
): SuperAdminMutationDecision => ({ allowed: false, code, message, nextRegistry: registry });

function candidateDenial(registry: SuperAdminRegistry, candidate: SuperAdminCandidate): SuperAdminMutationDecision | undefined {
  if (sameUser(registry.primaryUserId, candidate.userId)) {
    return deny(registry, "CANDIDATE_IS_PRIMARY", "The protected Primary Super Admin cannot occupy the Second Super Admin slot");
  }
  if (!candidate.membershipApproved) {
    return deny(registry, "CANDIDATE_NOT_APPROVED", "The candidate must be an approved GNSRL member");
  }
  if (candidate.membershipStatus !== "active") {
    return deny(registry, "CANDIDATE_NOT_ACTIVE", "The candidate must have an active, non-expired membership");
  }
  if (!candidate.primaryEmailVerified) {
    return deny(registry, "CANDIDATE_EMAIL_NOT_VERIFIED", "The candidate's Primary E-mail must be verified");
  }
  return undefined;
}

export function evaluateSuperAdminMutation(request: SuperAdminMutationRequest): SuperAdminMutationDecision {
  const registryIssue = validateSuperAdminRegistry(request.registry)[0];
  if (registryIssue) return deny(request.registry, registryIssue.code, registryIssue.message);
  if (!sameUser(request.actorUserId, request.registry.primaryUserId)) {
    return deny(request.registry, "PRIMARY_ONLY", "Only the protected Primary Super Admin can manage the Second Super Admin slot");
  }
  if (!request.recentAuthentication) {
    return deny(request.registry, "RECENT_AUTHENTICATION_REQUIRED", "Reconfirm the Primary Super Admin session before changing Super Admin access");
  }

  const { mutation, registry } = request;
  if (mutation.kind === "appoint") {
    if (registry.secondaryUserId !== null) {
      return deny(registry, "SECONDARY_SLOT_OCCUPIED", "The Second Super Admin slot is already occupied");
    }
    const candidateIssue = candidateDenial(registry, mutation.candidate);
    if (candidateIssue) return candidateIssue;
    return {
      allowed: true,
      nextRegistry: { ...registry, secondaryUserId: mutation.candidate.userId },
      sessionUserIdsToEnd: [mutation.candidate.userId],
    };
  }

  if (registry.secondaryUserId === null) {
    return deny(registry, "SECONDARY_SLOT_EMPTY", "The Second Super Admin slot is empty");
  }
  if (!sameUser(registry.secondaryUserId, mutation.targetUserId)) {
    return deny(registry, "SECONDARY_TARGET_MISMATCH", "The requested user does not occupy the Second Super Admin slot");
  }
  if (mutation.kind === "revoke") {
    return {
      allowed: true,
      nextRegistry: { ...registry, secondaryUserId: null },
      sessionUserIdsToEnd: [registry.secondaryUserId],
    };
  }
  if (sameUser(registry.secondaryUserId, mutation.candidate.userId)) {
    return deny(registry, "CANDIDATE_IS_CURRENT_SECONDARY", "Choose a different eligible member for replacement");
  }
  const candidateIssue = candidateDenial(registry, mutation.candidate);
  if (candidateIssue) return candidateIssue;
  return {
    allowed: true,
    nextRegistry: { ...registry, secondaryUserId: mutation.candidate.userId },
    sessionUserIdsToEnd: [registry.secondaryUserId, mutation.candidate.userId],
  };
}

export type ProtectedAccountMutation = "demote" | "deactivate" | "delete" | "change_login_email";

export function primaryAccountMutationAllowed(
  registry: SuperAdminRegistry,
  targetUserId: AdminUserId,
  mutation: ProtectedAccountMutation,
): boolean {
  if (!sameUser(registry.primaryUserId, targetUserId)) return true;
  return mutation === "change_login_email";
}
