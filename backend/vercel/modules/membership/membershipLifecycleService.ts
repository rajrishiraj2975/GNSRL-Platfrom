import { randomBytes, randomUUID } from "node:crypto";
import type { InStatement } from "@libsql/client/web";
import { firstRow, rows } from "../../database";
import { ApiError } from "../../http";
import { parseMemberVisibility } from "../../memberPositions";
import { hashPassword, type AuthorizedUser } from "../../security";
import { executeAuditedMutation, type OutboxEvent } from "../../transactionalEvents";

type DatabaseRecord = Record<string, unknown>;
const numberValue = (value: unknown) => Number(value ?? 0);
const stringValue = (value: unknown) => String(value ?? "");

type ApprovalInput = {
  request: Request;
  actor: AuthorizedUser;
  application: DatabaseRecord;
  requestId: number;
  startDate: Date;
  tenureMonths: number;
  paymentStatus: "paid" | "pending";
  paymentReference: string;
  publicVisibility: unknown;
  replacementMemberId?: unknown;
  eventKey?: string;
};

type RejectionInput = {
  request: Request;
  actor: AuthorizedUser;
  application: DatabaseRecord;
  requestId: number;
  eventKey?: string;
};

type ActivationInput = {
  request: Request;
  actor: AuthorizedUser;
  member: DatabaseRecord;
  memberId: number;
  isActive: boolean;
  reason: string;
  eventKey?: string;
};

type RecoveryInput = {
  request: Request;
  actor: AuthorizedUser;
  member: DatabaseRecord;
  memberId: number;
};

const dateString = (date: Date) => date.toISOString().slice(0, 10);

const addMonths = (start: Date, months: number) => {
  const day = start.getUTCDate();
  const target = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target;
};

const orderedMemberIds = async (list: "about" | "team") => (await rows(
  `SELECT id FROM members WHERE is_deleted = 0 AND is_active = 1 AND end_date >= date('now')
   AND ${list === "about" ? "show_on_about = 1" : "show_on_team = 1 AND show_on_about = 0"}
   ORDER BY display_order, id`,
)).map((row) => numberValue(row.id));

const existingVisibilityStatements = (about: number[], team: number[]): InStatement[] => [
  ...about.map((id, index) => ({
    sql: "UPDATE members SET show_on_about = 1, show_on_team = 1, display_order = ?, position_code = '' WHERE id = ?",
    args: [index + 1, id],
  })),
  ...team.map((id, index) => ({
    sql: "UPDATE members SET show_on_about = 0, show_on_team = 1, display_order = ?, position_code = '' WHERE id = ?",
    args: [index + 1, id],
  })),
];

const approvalVisibilityStatements = async (
  requestId: number,
  requested: unknown,
  requestedReplacementId: unknown,
) => {
  const visibility = parseMemberVisibility(requested);
  const [about, team] = await Promise.all([orderedMemberIds("about"), orderedMemberIds("team")]);
  if (visibility === "about" && about.length >= 8) {
    const replacementId = Number(requestedReplacementId ?? 0);
    if (!replacementId || !about.includes(replacementId)) {
      throw new ApiError(409, "The About Page already has eight members. Select an About member to move to Team Only.");
    }
    about.splice(about.indexOf(replacementId), 1);
    team.push(replacementId);
  }
  const newPosition = visibility === "about" ? about.length + 1 : visibility === "team" ? team.length + 1 : 0;
  const statements = existingVisibilityStatements(about, team);
  if (visibility !== "none") {
    statements.push({
      sql: `UPDATE members SET show_on_about = ?, show_on_team = 1, display_order = ?, position_code = ''
        WHERE request_id = ?`,
      args: [visibility === "about" ? 1 : 0, newPosition, requestId],
    });
  }
  return statements;
};

const deactivationVisibilityStatements = async (memberId: number) => {
  const [about, team] = await Promise.all([orderedMemberIds("about"), orderedMemberIds("team")]);
  return existingVisibilityStatements(
    about.filter((id) => id !== memberId),
    team.filter((id) => id !== memberId),
  );
};

const emailEvent = (
  messageType: string,
  aggregateId: number,
  recipient: string,
  values: Record<string, string>,
  eventKey?: string,
): OutboxEvent => ({
  eventType: "email.workflow",
  aggregateType: "membership",
  aggregateId,
  eventKey: eventKey ?? randomUUID(),
  payload: { messageType, recipient, values },
});

const membershipIdFrom = (setting: DatabaseRecord, startDate: Date) => {
  const year = String(startDate.getUTCFullYear());
  const parts = [stringValue(setting.prefix)];
  if (Boolean(numberValue(setting.include_year))) {
    parts.push(numberValue(setting.year_digits) === 2 ? year.slice(-2) : year);
  }
  parts.push(String(numberValue(setting.next_number)).padStart(numberValue(setting.digits), "0"));
  return parts.filter(Boolean).join(stringValue(setting.separator));
};

export const approveMembershipApplication = async (input: ApprovalInput) => {
  const setting = await firstRow("SELECT * FROM membership_id_settings WHERE id = 1");
  if (!setting) throw new ApiError(503, "Membership ID setup is unavailable");
  const membershipId = membershipIdFrom(setting as DatabaseRecord, input.startDate);
  const startDate = dateString(input.startDate);
  const endDate = dateString(addMonths(input.startDate, input.tenureMonths));
  const email = stringValue(input.application.email).toLowerCase();
  const fullName = stringValue(input.application.full_name);
  const visibility = await approvalVisibilityStatements(
    input.requestId,
    input.publicVisibility,
    input.replacementMemberId,
  );
  await executeAuditedMutation({
    request: input.request,
    user: input.actor,
    statements: [
      {
        sql: `UPDATE membership_id_settings
          SET next_number = CASE WHEN next_number = ? THEN next_number + 1 ELSE NULL END WHERE id = 1`,
        args: [numberValue(setting.next_number)],
      },
      {
        sql: `INSERT INTO members(
          request_id, membership_id, full_name, email, start_date, end_date, tenure_months,
          region, current_role, organization, pathway
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          input.requestId, membershipId, fullName, email, startDate, endDate, input.tenureMonths,
          stringValue(input.application.region), stringValue(input.application.current_role),
          stringValue(input.application.organization), stringValue(input.application.pathway),
        ],
      },
      {
        sql: "UPDATE membership_requests SET status = 'approved', payment_status = ?, payment_reference = ? WHERE id = ?",
        args: [input.paymentStatus, input.paymentReference, input.requestId],
      },
      ...visibility,
      {
        sql: `INSERT INTO admin_users(username, full_name, display_name, password_hash, is_active, invitation_status)
          SELECT ?, ?, ?, ?, 0, 'revoked'
          WHERE NOT EXISTS (SELECT 1 FROM admin_users WHERE username = ? OR secondary_email = ?)`,
        args: [email, fullName, fullName, hashPassword(randomBytes(48).toString("base64url")), email, email],
      },
    ],
    audit: {
      action: "Approved",
      area: "Applications",
      summary: `${input.actor.full_name || input.actor.username} approved ${fullName} as member ${membershipId}.`,
      method: "POST",
      path: `admin/membership-requests/${input.requestId}/approve`,
      targetId: String(input.requestId),
    },
    outbox: [emailEvent("membership_approved", input.requestId, email, {
      full_name: fullName,
      membership_id: membershipId,
      membership_start_date: startDate,
      membership_end_date: endDate,
      registration_email: email,
    }, input.eventKey ?? `membership-approved:${input.requestId}`)],
  });
  return { membershipId };
};

export const rejectMembershipApplication = async (input: RejectionInput) => {
  const email = stringValue(input.application.email).toLowerCase();
  const fullName = stringValue(input.application.full_name);
  try {
    await executeAuditedMutation({
      request: input.request,
      user: input.actor,
      statements: [{
        sql: `UPDATE membership_requests
          SET status = CASE WHEN status IN ('pending', 'under_review') THEN 'rejected' ELSE NULL END WHERE id = ?`,
        args: [input.requestId],
      }],
      audit: {
        action: "Rejected",
        area: "Applications",
        summary: `${input.actor.full_name || input.actor.username} rejected the membership application from ${fullName}.`,
        method: "POST",
        path: `admin/membership-requests/${input.requestId}/reject`,
        targetId: String(input.requestId),
      },
      outbox: [emailEvent("membership_rejected", input.requestId, email, {
        full_name: fullName,
        registration_email: email,
      }, input.eventKey ?? `membership-rejected:${input.requestId}`)],
    });
  } catch (error) {
    const latest = await firstRow("SELECT status FROM membership_requests WHERE id = ?", [input.requestId]);
    if (latest && !["pending", "under_review"].includes(stringValue(latest.status))) {
      throw new ApiError(409, "This membership application has already been decided");
    }
    throw error;
  }
};

export const changeMemberActivation = async (input: ActivationInput) => {
  const email = stringValue(input.member.email).toLowerCase();
  const fullName = stringValue(input.member.full_name);
  const membershipId = stringValue(input.member.membership_id);
  const statements: InStatement[] = [
    ...(!input.isActive ? await deactivationVisibilityStatements(input.memberId) : []),
    {
      sql: `UPDATE members SET is_active = CASE WHEN is_active = ? THEN ? ELSE NULL END,
        show_on_about = CASE WHEN ? = 1 THEN show_on_about ELSE 0 END,
        show_on_team = CASE WHEN ? = 1 THEN show_on_team ELSE 0 END,
        display_order = CASE WHEN ? = 1 THEN display_order ELSE 0 END,
        deactivated_at = CASE WHEN ? = 1 THEN NULL ELSE CURRENT_TIMESTAMP END, deactivation_reason = ? WHERE id = ?`,
      args: [input.isActive ? 0 : 1, input.isActive ? 1 : 0, input.isActive ? 1 : 0, input.isActive ? 1 : 0, input.isActive ? 1 : 0, input.isActive ? 1 : 0, input.reason, input.memberId],
    },
    {
      sql: "UPDATE admin_users SET is_active = ? WHERE username = ? OR secondary_email = ?",
      args: [input.isActive ? 1 : 0, email, email],
    },
    ...(!input.isActive ? [{
      sql: `UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE ended_at IS NULL
        AND user_id IN (SELECT id FROM admin_users WHERE username = ? OR secondary_email = ?)`,
      args: [email, email],
    }] : []),
  ];
  try {
    await executeAuditedMutation({
      request: input.request,
      user: input.actor,
      statements,
      audit: {
        action: input.isActive ? "Activated member" : "Deactivated member",
        area: "Members",
        summary: `${input.actor.full_name || input.actor.username} ${input.isActive ? "activated" : "deactivated"} ${fullName}${input.reason ? `: ${input.reason}` : "."}`,
        method: "PUT",
        path: `admin/members/${input.memberId}/activation`,
        targetId: String(input.memberId),
      },
      outbox: input.isActive ? [] : [emailEvent("membership_deactivated", input.memberId, email, {
        full_name: fullName,
        membership_id: membershipId,
        membership_start_date: stringValue(input.member.start_date),
        membership_end_date: stringValue(input.member.end_date),
        deactivation_reason: input.reason,
      }, input.eventKey)],
    });
  } catch (error) {
    const latest = await firstRow("SELECT is_active FROM members WHERE id = ?", [input.memberId]);
    if (latest && Boolean(numberValue(latest.is_active)) === input.isActive) {
      throw new ApiError(409, `This member is already ${input.isActive ? "active" : "deactivated"}`);
    }
    throw error;
  }
};

/**
 * Restores the same soft-deleted member row and Membership ID. Membership and
 * Admin access deliberately remain inactive until separately reviewed.
 */
export const recoverDeletedMember = async (input: RecoveryInput) => {
  const email = stringValue(input.member.email).toLowerCase();
  const fullName = stringValue(input.member.full_name);
  const membershipId = stringValue(input.member.membership_id);
  await executeAuditedMutation({
    request: input.request,
    user: input.actor,
    statements: [
      {
        sql: `UPDATE members SET is_deleted = 0, deleted_at = NULL, deleted_by = NULL,
          is_active = 0, show_on_about = 0, show_on_team = 0, display_order = 0,
          position_code = '', deactivated_at = CURRENT_TIMESTAMP,
          deactivation_reason = 'Recovered from Deleted; Super Admin activation required'
          WHERE id = ? AND is_deleted = 1`,
        args: [input.memberId],
      },
      {
        sql: "UPDATE admin_users SET is_active = 0 WHERE username = ? OR secondary_email = ?",
        args: [email, email],
      },
      {
        sql: `UPDATE admin_sessions SET ended_at = CURRENT_TIMESTAMP WHERE ended_at IS NULL
          AND user_id IN (SELECT id FROM admin_users WHERE username = ? OR secondary_email = ?)`,
        args: [email, email],
      },
    ],
    audit: {
      action: "Recovered member",
      area: "Members",
      summary: `${input.actor.full_name || input.actor.username} recovered ${fullName} with the same Membership ID ${membershipId}; Membership and Admin access remain inactive pending review.`,
      method: "POST",
      path: `admin/members/${input.memberId}/restore`,
      targetId: String(input.memberId),
    },
  });
};
