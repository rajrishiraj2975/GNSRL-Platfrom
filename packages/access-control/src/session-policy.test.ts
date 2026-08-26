import assert from "node:assert/strict";
import test from "node:test";

import {
  classifyAdminSession,
  decideLoginSession,
  terminatedSessionMessage,
  type AdminSessionSnapshot,
} from "./session-policy.ts";

const now = "2026-08-26T12:00:00.000Z";
const session = (overrides: Partial<AdminSessionSnapshot> = {}): AdminSessionSnapshot => ({
  id: "session-1",
  userId: "admin-1",
  createdAt: "2026-08-26T08:00:00.000Z",
  lastSeenAt: "2026-08-26T11:30:00.000Z",
  endedAt: null,
  ...overrides,
});

test("session activity uses a 60-minute idle and 12-hour absolute limit", () => {
  assert.equal(classifyAdminSession(session(), now), "active");
  assert.equal(classifyAdminSession(session({ lastSeenAt: "2026-08-26T11:00:00.000Z" }), now), "idle_expired");
  assert.equal(classifyAdminSession(session({ createdAt: "2026-08-26T00:00:00.000Z" }), now), "absolute_expired");
  assert.equal(classifyAdminSession(session({ endedAt: "2026-08-26T10:00:00.000Z" }), now), "ended");
  assert.equal(classifyAdminSession(session({ lastSeenAt: "bad-date" }), now), "invalid");
});

test("invalid credentials never disclose or terminate an existing session", () => {
  assert.deepEqual(decideLoginSession({
    credentialsValid: false,
    sessions: [session()],
    terminateExistingConfirmed: true,
    now,
  }), {
    outcome: "invalid_credentials",
    createSession: false,
    sessionIdsToEnd: [],
  });
});

test("a valid login with no active session closes stale rows and creates one session", () => {
  const decision = decideLoginSession({
    credentialsValid: true,
    sessions: [session({ id: "stale", lastSeenAt: "2026-08-26T10:00:00.000Z" })],
    terminateExistingConfirmed: false,
    now,
  });

  assert.deepEqual(decision, {
    outcome: "create_session",
    createSession: true,
    sessionIdsToEnd: ["stale"],
  });
});

test("a second login returns the exact conflict prompt for every Admin", () => {
  const decision = decideLoginSession({
    credentialsValid: true,
    sessions: [session()],
    terminateExistingConfirmed: false,
    now,
  });

  assert.deepEqual(decision, {
    outcome: "active_session_conflict",
    createSession: false,
    sessionIdsToEnd: [],
    title: "User already logged in",
    message: "This account has an active Admin Panel session.",
  });
});

test("confirmation ends all open rows before creating the replacement session", () => {
  const decision = decideLoginSession({
    credentialsValid: true,
    sessions: [
      session({ id: "active" }),
      session({ id: "stale", lastSeenAt: "2026-08-26T10:00:00.000Z" }),
    ],
    terminateExistingConfirmed: true,
    now,
  });

  assert.deepEqual(decision, {
    outcome: "terminate_and_create",
    createSession: true,
    sessionIdsToEnd: ["stale", "active"],
  });
  assert.deepEqual(terminatedSessionMessage, {
    title: "Session terminated",
    message: "This session was terminated because the account logged in from another location.",
  });
});
