import type { AdminUserId } from "./super-admin.ts";

export interface LoginAddress {
  email: string;
  kind: "primary" | "secondary";
  verified: boolean;
}

export interface VerifiedLoginIdentity {
  userId: AdminUserId;
  primaryEmail: string;
  secondaryEmail: string | null;
  acceptedLoginEmails: readonly string[];
}

export type LoginIdentityIssueCode =
  | "PRIMARY_REQUIRED"
  | "TOO_MANY_ADDRESSES"
  | "INVALID_EMAIL"
  | "UNVERIFIED_ADDRESS"
  | "DUPLICATE_ADDRESS"
  | "MULTIPLE_PRIMARY_ADDRESSES";

export interface LoginIdentityIssue {
  code: LoginIdentityIssueCode;
  email?: string;
  message: string;
}

export type LoginIdentityValidation =
  | { valid: true; identity: VerifiedLoginIdentity; issues: readonly [] }
  | { valid: false; issues: readonly LoginIdentityIssue[] };

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const normalizeLoginEmail = (email: string): string => email.trim().toLowerCase();

export function validateLoginIdentity(
  userId: AdminUserId,
  addresses: readonly LoginAddress[],
): LoginIdentityValidation {
  const issues: LoginIdentityIssue[] = [];
  if (addresses.length > 2) {
    issues.push({ code: "TOO_MANY_ADDRESSES", message: "An Admin identity can have no more than two verified login addresses" });
  }

  const normalized = addresses.map((address) => ({ ...address, email: normalizeLoginEmail(address.email) }));
  const primaryAddresses = normalized.filter((address) => address.kind === "primary");
  if (primaryAddresses.length === 0) {
    issues.push({ code: "PRIMARY_REQUIRED", message: "A verified Primary E-mail is required" });
  } else if (primaryAddresses.length > 1) {
    issues.push({ code: "MULTIPLE_PRIMARY_ADDRESSES", message: "An Admin identity can have only one Primary E-mail" });
  }

  const seen = new Set<string>();
  for (const address of normalized) {
    if (!emailPattern.test(address.email)) {
      issues.push({ code: "INVALID_EMAIL", email: address.email, message: `Invalid login E-mail: ${address.email || "(blank)"}` });
    }
    if (!address.verified) {
      issues.push({ code: "UNVERIFIED_ADDRESS", email: address.email, message: `${address.email || "The address"} is not verified` });
    }
    if (seen.has(address.email)) {
      issues.push({ code: "DUPLICATE_ADDRESS", email: address.email, message: `${address.email} is assigned more than once` });
    }
    seen.add(address.email);
  }

  if (issues.length > 0) return { valid: false, issues };
  const primaryEmail = primaryAddresses[0].email;
  const secondaryEmail = normalized.find((address) => address.kind === "secondary")?.email ?? null;
  return {
    valid: true,
    identity: {
      userId,
      primaryEmail,
      secondaryEmail,
      acceptedLoginEmails: secondaryEmail ? [primaryEmail, secondaryEmail] : [primaryEmail],
    },
    issues: [],
  };
}

export const acceptsLoginEmail = (identity: VerifiedLoginIdentity, suppliedEmail: string): boolean => (
  identity.acceptedLoginEmails.includes(normalizeLoginEmail(suppliedEmail))
);

export const primaryCommunicationEmail = (identity: VerifiedLoginIdentity): string => identity.primaryEmail;

export type PrimaryEmailChangeDecision =
  | { allowed: true; identity: VerifiedLoginIdentity; sessionsMustEnd: true }
  | { allowed: false; code: "INVALID_EMAIL" | "EMAIL_NOT_VERIFIED" | "EMAIL_NOT_UNIQUE" | "EMAIL_UNCHANGED"; message: string };

export function changePrimaryLoginEmail(input: {
  identity: VerifiedLoginIdentity;
  newEmail: string;
  newEmailVerified: boolean;
  globallyUnique: boolean;
  retainPreviousPrimaryAsSecondary: boolean;
}): PrimaryEmailChangeDecision {
  const newEmail = normalizeLoginEmail(input.newEmail);
  if (!emailPattern.test(newEmail)) {
    return { allowed: false, code: "INVALID_EMAIL", message: "Enter a valid proposed Primary E-mail" };
  }
  if (!input.newEmailVerified) {
    return { allowed: false, code: "EMAIL_NOT_VERIFIED", message: "Verify the proposed Primary E-mail before activating it" };
  }
  if (!input.globallyUnique && !input.identity.acceptedLoginEmails.includes(newEmail)) {
    return { allowed: false, code: "EMAIL_NOT_UNIQUE", message: "That E-mail is linked to another Admin identity" };
  }
  if (newEmail === input.identity.primaryEmail) {
    return { allowed: false, code: "EMAIL_UNCHANGED", message: "The proposed E-mail is already the Primary E-mail" };
  }

  const secondaryEmail = input.retainPreviousPrimaryAsSecondary
    ? input.identity.primaryEmail
    : input.identity.secondaryEmail === newEmail
      ? null
      : input.identity.secondaryEmail;
  return {
    allowed: true,
    identity: {
      ...input.identity,
      primaryEmail: newEmail,
      secondaryEmail,
      acceptedLoginEmails: secondaryEmail ? [newEmail, secondaryEmail] : [newEmail],
    },
    sessionsMustEnd: true,
  };
}

export type SecondaryEmailChangeDecision =
  | { allowed: true; identity: VerifiedLoginIdentity; sessionsMustEnd: false }
  | { allowed: false; code: "INVALID_EMAIL" | "EMAIL_NOT_VERIFIED" | "EMAIL_NOT_UNIQUE" | "EMAIL_MATCHES_PRIMARY"; message: string };

export function setSecondaryLoginEmail(input: {
  identity: VerifiedLoginIdentity;
  newEmail: string | null;
  newEmailVerified: boolean;
  globallyUnique: boolean;
}): SecondaryEmailChangeDecision {
  if (input.newEmail === null || input.newEmail.trim() === "") {
    return {
      allowed: true,
      identity: {
        ...input.identity,
        secondaryEmail: null,
        acceptedLoginEmails: [input.identity.primaryEmail],
      },
      sessionsMustEnd: false,
    };
  }

  const newEmail = normalizeLoginEmail(input.newEmail);
  if (!emailPattern.test(newEmail)) {
    return { allowed: false, code: "INVALID_EMAIL", message: "Enter a valid proposed Secondary E-mail" };
  }
  if (newEmail === input.identity.primaryEmail) {
    return { allowed: false, code: "EMAIL_MATCHES_PRIMARY", message: "Primary and Secondary E-mail must be different" };
  }
  if (!input.newEmailVerified) {
    return { allowed: false, code: "EMAIL_NOT_VERIFIED", message: "Verify the proposed Secondary E-mail before activating it" };
  }
  if (!input.globallyUnique && newEmail !== input.identity.secondaryEmail) {
    return { allowed: false, code: "EMAIL_NOT_UNIQUE", message: "That E-mail is linked to another Admin identity" };
  }
  return {
    allowed: true,
    identity: {
      ...input.identity,
      secondaryEmail: newEmail,
      acceptedLoginEmails: [input.identity.primaryEmail, newEmail],
    },
    sessionsMustEnd: false,
  };
}
