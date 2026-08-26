import type { Row } from "@libsql/client/web";
import { executeBatch, rows } from "./database";
import { ApiError } from "./http";

export type MemberVisibility = "about" | "team" | "none";
export type MemberList = Exclude<MemberVisibility, "none">;

const eligibleMemberCondition = `
  is_deleted = 0
  AND is_active = 1
  AND end_date >= date('now')
`;

export const parseMemberVisibility = (value: unknown): MemberVisibility => {
  const visibility = String(value ?? "none").trim().toLowerCase();
  if (visibility === "about" || visibility === "team" || visibility === "none") return visibility;
  throw new ApiError(422, "Public visibility must be About + Team, Team Only or Not Displayed");
};

const orderedAboutMembers = () => rows(
  `SELECT id FROM members
   WHERE ${eligibleMemberCondition} AND show_on_about = 1
   ORDER BY display_order ASC, id ASC`,
);

const orderedTeamOnlyMembers = () => rows(
  `SELECT id FROM members
   WHERE ${eligibleMemberCondition} AND show_on_team = 1 AND show_on_about = 0
   ORDER BY display_order ASC, id ASC`,
);

const memberIds = (members: Row[]) => members.map((member) => Number(member.id));
const withoutMember = (members: number[], memberId: number) => members.filter((id) => id !== memberId);

const persistLists = async (about: number[], teamOnly: number[], resetIds: number[] = []) => {
  const affected = [...new Set([...about, ...teamOnly, ...resetIds])];
  if (!affected.length) return;
  await executeBatch([
    ...affected.map((id) => ({
      sql: "UPDATE members SET show_on_about = 0, show_on_team = 0, display_order = 0, position_code = '' WHERE id = ?",
      args: [id],
    })),
    ...about.map((id, index) => ({
      sql: "UPDATE members SET show_on_about = 1, show_on_team = 1, display_order = ?, position_code = '' WHERE id = ?",
      args: [index + 1, id],
    })),
    ...teamOnly.map((id, index) => ({
      sql: "UPDATE members SET show_on_about = 0, show_on_team = 1, display_order = ?, position_code = '' WHERE id = ?",
      args: [index + 1, id],
    })),
  ]);
};

export const clearMemberVisibility = async (memberId: number) => {
  const about = withoutMember(memberIds(await orderedAboutMembers()), memberId);
  const teamOnly = withoutMember(memberIds(await orderedTeamOnlyMembers()), memberId);
  await persistLists(about, teamOnly, [memberId]);
};

export const validateMemberVisibility = async (
  memberId: number,
  requestedVisibility: unknown,
  requestedReplacementId?: unknown,
) => {
  const visibility = parseMemberVisibility(requestedVisibility);
  if (visibility !== "about") return visibility;
  const about = withoutMember(memberIds(await orderedAboutMembers()), memberId);
  if (about.length < 8) return visibility;
  const replacementId = Number(requestedReplacementId ?? 0);
  if (!replacementId || !about.includes(replacementId)) {
    throw new ApiError(409, "The About Page already has eight members. Select an About member to move to Team Only.");
  }
  return visibility;
};

export const setMemberVisibility = async (
  memberId: number,
  requestedVisibility: unknown,
  requestedReplacementId?: unknown,
) => {
  const visibility = await validateMemberVisibility(memberId, requestedVisibility, requestedReplacementId);
  const currentAbout = memberIds(await orderedAboutMembers());
  const currentTeamOnly = memberIds(await orderedTeamOnlyMembers());
  if (
    (visibility === "about" && currentAbout.includes(memberId))
    || (visibility === "team" && currentTeamOnly.includes(memberId))
    || (visibility === "none" && !currentAbout.includes(memberId) && !currentTeamOnly.includes(memberId))
  ) return;
  const about = withoutMember(currentAbout, memberId);
  const teamOnly = withoutMember(currentTeamOnly, memberId);
  const resetIds = [memberId];

  if (visibility === "about") {
    if (about.length >= 8) {
      const replacementId = Number(requestedReplacementId ?? 0);
      if (!replacementId || !about.includes(replacementId)) {
        throw new ApiError(409, "The About Page already has eight members. Select an About member to move to Team Only.");
      }
      about.splice(about.indexOf(replacementId), 1);
      if (!teamOnly.includes(replacementId)) teamOnly.push(replacementId);
      resetIds.push(replacementId);
    }
    about.push(memberId);
  } else if (visibility === "team") {
    teamOnly.push(memberId);
  }

  await persistLists(about, teamOnly, resetIds);
};

export const reorderMemberList = async (list: MemberList, requestedIds: unknown) => {
  if (!Array.isArray(requestedIds)) throw new ApiError(422, "An ordered member list is required");
  const normalized = requestedIds.map((value) => Number(value));
  if (normalized.some((id) => !Number.isInteger(id) || id < 1) || new Set(normalized).size !== normalized.length) {
    throw new ApiError(422, "The ordered member list contains an invalid or duplicate member");
  }

  const about = memberIds(await orderedAboutMembers());
  const teamOnly = memberIds(await orderedTeamOnlyMembers());
  const current = list === "about" ? about : teamOnly;
  const currentSorted = [...current].sort((a, b) => a - b);
  const requestedSorted = [...normalized].sort((a, b) => a - b);
  const sameMembers = currentSorted.length === requestedSorted.length
    && currentSorted.every((id, index) => id === requestedSorted[index]);
  if (!sameMembers) throw new ApiError(409, "The public member list changed. Refresh it before reordering.");
  if (list === "about" && normalized.length > 8) throw new ApiError(409, "The About Page can display no more than eight members");

  await persistLists(list === "about" ? normalized : about, list === "team" ? normalized : teamOnly);
};
