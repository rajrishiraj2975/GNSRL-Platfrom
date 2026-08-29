import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  executeAuditedMutation: vi.fn(),
  firstRow: vi.fn(),
  rows: vi.fn(),
}));

vi.mock("../../backend/vercel/database", () => ({
  firstRow: mocks.firstRow,
  rows: mocks.rows,
  numberValue: (value: unknown) => Number(value ?? 0),
  stringValue: (value: unknown) => String(value ?? ""),
}));

vi.mock("../../backend/vercel/security", () => ({
  authorize: mocks.authorize,
  hashPassword: () => "new-password-hash",
  passwordPolicyError: (password: string) => password === "N!1234ew" ? "" : "Password policy failed",
  verifyPassword: (password: string, encoded: string) => password === "C!1234urrent" && encoded === "current-password-hash",
}));

vi.mock("../../backend/vercel/transactionalEvents", () => ({
  executeAuditedMutation: mocks.executeAuditedMutation,
}));

import { handleAdminSuperAdminRoutes } from "../../backend/vercel/adminSuperAdminRoutes";
import { bindConfiguredPrimarySuperAdmin, superAdminProtectionStatements } from "../../backend/vercel/modules/access/superAdminSchema";

const primary = {
  id: 1,
  username: "primary@example.org",
  secondary_email: "alias@example.org",
  full_name: "Primary Owner",
  display_name: "Primary Owner",
  password_hash: "current-password-hash",
  is_active: 1,
  is_super_admin: 1,
  sa_slot: "primary",
  primary_email_verified: 1,
  force_password_change: 0,
  invitation_status: "active",
};

const secondary = {
  id: 2,
  username: "second@example.org",
  secondary_email: "",
  full_name: "Second Admin",
  display_name: "Second Admin",
  password_hash: "current-password-hash",
  is_active: 1,
  is_super_admin: 1,
  sa_slot: "secondary",
  primary_email_verified: 1,
  force_password_change: 0,
  invitation_status: "active",
};

const candidate = {
  id: 3,
  username: "candidate@example.org",
  secondary_email: "",
  full_name: "Eligible Candidate",
  display_name: "Eligible Candidate",
  password_hash: "current-password-hash",
  is_active: 1,
  is_super_admin: 0,
  sa_slot: "none",
  primary_email_verified: 1,
  force_password_change: 0,
  invitation_status: "active",
  member_id: 30,
  member_is_active: 1,
  member_is_deleted: 0,
  membership_id: "GNSRL-0030",
  membership_end_date: "2030-12-31",
};

const authorized = (row = primary) => ({
  id: row.id,
  username: row.username,
  full_name: row.full_name,
  roles: [],
  permissions: [],
  approval_scopes: [],
  session_id: "session-1",
  is_super_admin: true,
  is_master_admin: true,
});

const request = (method: string, path: string, body?: Record<string, unknown>) => new Request(`http://localhost/api/${path}`, {
  method,
  headers: { authorization: "Bearer test", "content-type": "application/json" },
  body: body ? JSON.stringify(body) : undefined,
});

const configureDatabase = (slots: Array<Record<string, unknown>>, candidateValue = candidate) => {
  mocks.rows.mockImplementation(async (sql: string) => {
    if (sql.includes("sa_slot IN")) return slots;
    if (sql.includes("FROM roles JOIN user_roles")) return [];
    if (sql.includes("FROM admin_users AS users") && sql.includes("ORDER BY COALESCE")) return [candidateValue];
    return [];
  });
  mocks.firstRow.mockImplementation(async (sql: string, args?: unknown[]) => {
    if (sql.includes("system_email_settings")) return { sender_email: "sender@example.org", reply_to_email: "support@example.org" };
    if (sql.includes("id != ?")) return undefined;
    if (sql.includes("FROM admin_users AS users")) return Number(args?.[0]) === candidateValue.id ? candidateValue : undefined;
    if (sql.includes("SELECT * FROM admin_users WHERE id")) return [primary, secondary, candidateValue].find((row) => row.id === Number(args?.[0]));
    return undefined;
  });
};

describe("Super Admin access routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authorize.mockResolvedValue(authorized());
    mocks.executeAuditedMutation.mockResolvedValue([]);
    configureDatabase([primary]);
  });

  test("lists the fixed slots and returns sa_slot to the UI", async () => {
    const response = await handleAdminSuperAdminRoutes(request("GET", "admin/super-admins"), "admin/super-admins");
    expect(response?.status).toBe(200);
    const view = await response?.json();
    expect(view).toMatchObject({
      max_super_admins: 2,
      current_user_sa_slot: "primary",
      can_manage_secondary: true,
      slots: { primary: { sa_slot: "primary", user_id: 1, force_password_change: false }, secondary: null },
    });
    expect(view.eligible_candidates[0]).toMatchObject({ user_id: 3, membership_id: "GNSRL-0030" });
  });

  test("appoints only an eligible candidate and commits Audit, notification and session closure together", async () => {
    const response = await handleAdminSuperAdminRoutes(request("POST", "admin/super-admins/secondary", {
      candidate_user_id: 3,
      current_password: "C!1234urrent",
    }), "admin/super-admins/secondary");

    expect(response?.status).toBe(201);
    expect(mocks.executeAuditedMutation).toHaveBeenCalledOnce();
    const mutation = mocks.executeAuditedMutation.mock.calls[0][0];
    expect(mutation.audit.action).toBe("Appointed Second SA");
    expect(mutation.statements.some((statement: { sql: string }) => statement.sql.includes("sa_slot = 'secondary'"))).toBe(true);
    expect(mutation.statements.some((statement: { sql: string }) => statement.sql.includes("admin_sessions"))).toBe(true);
    expect(mutation.outbox).toHaveLength(2);
    expect(mutation.outbox.every((event: { payload: { messageType: string } }) => event.payload.messageType === "admin_role_access_confirmation")).toBe(true);
  });

  test("a candidate without established credentials is promoted pending setup and receives the mandatory invitation", async () => {
    const pendingCandidate = { ...candidate, is_active: 0, invitation_status: "revoked", force_password_change: 0 };
    configureDatabase([primary], pendingCandidate);
    const response = await handleAdminSuperAdminRoutes(request("POST", "admin/super-admins/secondary", {
      candidate_user_id: 3,
      current_password: "C!1234urrent",
    }), "admin/super-admins/secondary");

    expect(response?.status).toBe(201);
    expect(await response?.json()).toMatchObject({ appointment: { invitation_required: true } });
    const mutation = mocks.executeAuditedMutation.mock.calls[0][0];
    const invitationInsert = mutation.statements.find((statement: { sql: string }) => statement.sql.includes("INSERT INTO admin_invitations"));
    expect(invitationInsert.args[1]).toMatch(/^[a-f0-9]{64}$/);
    expect(mutation.statements.some((statement: { sql: string }) => statement.sql.includes("invitation_status = 'pending'"))).toBe(true);
    expect(mutation.outbox.map((event: { payload: { messageType: string } }) => event.payload.messageType)).toContain("admin_access_invitation");
    expect(mutation.outbox.map((event: { payload: { messageType: string } }) => event.payload.messageType)).toContain("admin_role_access_confirmation");
  });

  test("the Second SA cannot appoint or replace another Super Admin", async () => {
    mocks.authorize.mockResolvedValue(authorized(secondary));
    configureDatabase([primary, secondary]);

    await expect(handleAdminSuperAdminRoutes(request("POST", "admin/super-admins/secondary", {
      candidate_user_id: 3,
      current_password: "C!1234urrent",
      replace_existing: true,
    }), "admin/super-admins/secondary")).rejects.toMatchObject({ status: 403 });
    expect(mocks.executeAuditedMutation).not.toHaveBeenCalled();
  });

  test("the Primary can revoke only the current Second SA and ordinary roles remain untouched", async () => {
    configureDatabase([primary, secondary]);
    const response = await handleAdminSuperAdminRoutes(request("POST", "admin/super-admins/secondary/revoke", {
      current_password: "C!1234urrent",
    }), "admin/super-admins/secondary/revoke");

    expect(response?.status).toBe(200);
    const mutation = mocks.executeAuditedMutation.mock.calls[0][0];
    expect(mutation.audit.action).toBe("Revoked Second SA");
    expect(mutation.statements[0].sql).toContain("is_super_admin = 0");
    expect(mutation.statements[0].sql).not.toContain("user_roles");
    expect(mutation.statements[1].sql).toContain("admin_sessions");
  });

  test("Primary E-mail change retains the former address as Secondary and ends every session", async () => {
    const response = await handleAdminSuperAdminRoutes(request("PUT", "admin/super-admins/primary-email", {
      new_email: "new-primary@example.org",
      current_password: "C!1234urrent",
      retain_previous_as_secondary: true,
      replace_existing_secondary: true,
    }), "admin/super-admins/primary-email");

    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({
      sa_slot: "primary",
      primary_email: "new-primary@example.org",
      secondary_email: "primary@example.org",
      session_terminated: true,
    });
    const mutation = mocks.executeAuditedMutation.mock.calls[0][0];
    expect(mutation.statements[0].args).toEqual(["new-primary@example.org", "primary@example.org", 1]);
    expect(mutation.statements[1].sql).toContain("admin_sessions");
    expect(mutation.outbox.map((event: { payload: { recipient: string } }) => event.payload.recipient).sort()).toEqual([
      "new-primary@example.org",
      "primary@example.org",
    ]);
  });

  test("selecting the existing Secondary E-mail swaps the communication address without creating another account", async () => {
    const response = await handleAdminSuperAdminRoutes(request("PUT", "admin/super-admins/primary-email", {
      new_email: "alias@example.org",
      current_password: "C!1234urrent",
      retain_previous_as_secondary: true,
      replace_existing_secondary: false,
    }), "admin/super-admins/primary-email");

    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({
      sa_slot: "primary",
      primary_email: "alias@example.org",
      secondary_email: "primary@example.org",
      session_terminated: true,
    });
    const mutation = mocks.executeAuditedMutation.mock.calls[0][0];
    expect(mutation.statements[0].args).toEqual(["alias@example.org", "primary@example.org", 1]);
    expect(mutation.statements[1].sql).toContain("admin_sessions");
    expect(mutation.audit.action).toBe("Changed Primary SA E-mail");
  });

  test("SA password change enforces confirmation and policy before ending sessions", async () => {
    await expect(handleAdminSuperAdminRoutes(request("PUT", "admin/super-admins/password", {
      current_password: "C!1234urrent",
      new_password: "weak",
      confirm_password: "weak",
    }), "admin/super-admins/password")).rejects.toMatchObject({ status: 422 });
    expect(mocks.executeAuditedMutation).not.toHaveBeenCalled();

    const response = await handleAdminSuperAdminRoutes(request("PUT", "admin/super-admins/password", {
      current_password: "C!1234urrent",
      new_password: "N!1234ew",
      confirm_password: "N!1234ew",
    }), "admin/super-admins/password");
    expect(await response?.json()).toEqual({ status: "updated", sa_slot: "primary", session_terminated: true });
    const mutation = mocks.executeAuditedMutation.mock.calls[0][0];
    expect(mutation.statements[0].args[0]).toBe("new-password-hash");
    expect(mutation.statements[1].sql).toContain("admin_sessions");
    expect(mutation.outbox).toHaveLength(1);
    expect(mutation.outbox[0].payload).toMatchObject({
      messageType: "admin_password_changed",
      recipient: "primary@example.org",
      values: {
        full_name: "Primary Owner",
        session_status: expect.stringContaining("sessions were ended"),
        admin_login_url: "http://localhost/admin",
      },
    });
  });

  test("Primary SA can add a globally unique Secondary login E-mail without changing communications or ending sessions", async () => {
    const response = await handleAdminSuperAdminRoutes(request("PUT", "admin/super-admins/secondary-email", {
      new_email: "second-login@example.org",
      current_password: "C!1234urrent",
    }), "admin/super-admins/secondary-email");

    expect(await response?.json()).toMatchObject({
      primary_email: "primary@example.org",
      secondary_email: "second-login@example.org",
      session_terminated: false,
    });
    const mutation = mocks.executeAuditedMutation.mock.calls[0][0];
    expect(mutation.statements).toHaveLength(1);
    expect(mutation.statements[0].args).toEqual(["second-login@example.org", 1]);
    expect(mutation.outbox.map((event: { payload: { recipient: string } }) => event.payload.recipient).sort()).toEqual([
      "primary@example.org",
      "second-login@example.org",
    ]);
  });
});

describe("Super Admin database protections", () => {
  test("exports immutable migration hooks for Primary protection and login identity uniqueness", () => {
    const sql = superAdminProtectionStatements.map((statement) => typeof statement === "string" ? statement : statement.sql).join("\n");
    expect(sql).toContain("protect_primary_sa_update");
    expect(sql).toContain("protect_primary_sa_delete");
    expect(sql).toContain("prevent_login_email_collision_update");
    expect(sql).toContain("idx_admin_secondary_email_unique");
    expect(sql).toContain("require_super_admin_slot_insert");
    expect(sql).toContain("require_super_admin_slot_update");
    expect(sql).toContain("force_password_change = 1");
  });

  test("binds the deployment-configured identity once without embedding a personal account", async () => {
    const previous = process.env.GNSRL_PRIMARY_SUPER_ADMIN_EMAIL;
    process.env.GNSRL_PRIMARY_SUPER_ADMIN_EMAIL = "owner@example.org";
    const execute = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 9, sa_slot: "secondary" }] })
      .mockResolvedValueOnce({ rows: [{ id: 1 }] });
    const batch = vi.fn().mockResolvedValue([]);
    try {
      await bindConfiguredPrimarySuperAdmin({ execute, batch } as never);
    } finally {
      if (previous === undefined) delete process.env.GNSRL_PRIMARY_SUPER_ADMIN_EMAIL;
      else process.env.GNSRL_PRIMARY_SUPER_ADMIN_EMAIL = previous;
    }
    expect(batch).toHaveBeenCalledOnce();
    const statements = batch.mock.calls[0][0];
    expect(statements[1].sql).toContain("is_super_admin = 0, sa_slot = 'none'");
    expect(statements[2].args).toEqual([9]);
    expect(statements[2].sql).toContain("sa_slot = 'primary'");
  });
});
