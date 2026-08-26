import type { AdminUserId } from "./super-admin.ts";

export const defaultSessionLimits = {
  idleMilliseconds: 60 * 60 * 1_000,
  absoluteMilliseconds: 12 * 60 * 60 * 1_000,
} as const;

export interface AdminSessionSnapshot {
  id: string;
  userId: AdminUserId;
  createdAt: Date | number | string;
  lastSeenAt: Date | number | string;
  endedAt: Date | number | string | null;
}

export type SessionState = "active" | "ended" | "idle_expired" | "absolute_expired" | "invalid";

export interface SessionLimits {
  idleMilliseconds: number;
  absoluteMilliseconds: number;
}

const timestamp = (value: Date | number | string): number => new Date(value).getTime();

export function classifyAdminSession(
  session: AdminSessionSnapshot,
  now: Date | number | string,
  limits: SessionLimits = defaultSessionLimits,
): SessionState {
  if (session.endedAt !== null) return "ended";
  const nowAt = timestamp(now);
  const createdAt = timestamp(session.createdAt);
  const lastSeenAt = timestamp(session.lastSeenAt);
  if (![nowAt, createdAt, lastSeenAt].every(Number.isFinite) || createdAt > nowAt || lastSeenAt > nowAt) return "invalid";
  if (nowAt - createdAt >= limits.absoluteMilliseconds) return "absolute_expired";
  if (nowAt - lastSeenAt >= limits.idleMilliseconds) return "idle_expired";
  return "active";
}

export type LoginSessionDecision =
  | {
      outcome: "invalid_credentials";
      createSession: false;
      sessionIdsToEnd: readonly [];
    }
  | {
      outcome: "create_session";
      createSession: true;
      sessionIdsToEnd: readonly string[];
    }
  | {
      outcome: "active_session_conflict";
      createSession: false;
      sessionIdsToEnd: readonly string[];
      title: "User already logged in";
      message: "This account has an active Admin Panel session.";
    }
  | {
      outcome: "terminate_and_create";
      createSession: true;
      sessionIdsToEnd: readonly string[];
    };

export function decideLoginSession(input: {
  credentialsValid: boolean;
  sessions: readonly AdminSessionSnapshot[];
  terminateExistingConfirmed: boolean;
  now: Date | number | string;
  limits?: SessionLimits;
}): LoginSessionDecision {
  if (!input.credentialsValid) {
    return { outcome: "invalid_credentials", createSession: false, sessionIdsToEnd: [] };
  }

  const openSessions = input.sessions.filter((session) => session.endedAt === null);
  const active = openSessions.filter((session) => classifyAdminSession(session, input.now, input.limits) === "active");
  const staleIds = openSessions.filter((session) => !active.includes(session)).map((session) => session.id);
  if (active.length === 0) {
    return { outcome: "create_session", createSession: true, sessionIdsToEnd: staleIds };
  }
  if (!input.terminateExistingConfirmed) {
    return {
      outcome: "active_session_conflict",
      createSession: false,
      sessionIdsToEnd: staleIds,
      title: "User already logged in",
      message: "This account has an active Admin Panel session.",
    };
  }
  return {
    outcome: "terminate_and_create",
    createSession: true,
    sessionIdsToEnd: [...staleIds, ...active.map((session) => session.id)],
  };
}

export const terminatedSessionMessage = {
  title: "Session terminated",
  message: "This session was terminated because the account logged in from another location.",
} as const;
