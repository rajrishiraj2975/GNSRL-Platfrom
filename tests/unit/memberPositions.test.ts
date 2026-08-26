import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../../backend/vercel/database", () => ({
  executeBatch: vi.fn(),
  rows: vi.fn(),
}));

import { executeBatch, rows } from "../../backend/vercel/database";
import {
  parseMemberVisibility,
  reorderMemberList,
  setMemberVisibility,
  validateMemberVisibility,
} from "../../backend/vercel/memberPositions";

const mockedRows = vi.mocked(rows);
const mockedExecuteBatch = vi.mocked(executeBatch);
const memberRows = (ids: number[]) => ids.map((id) => ({ id })) as never;
type SqlStatement = { sql: string; args?: unknown[] };

describe("public member positions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test.each([
    [undefined, "none"],
    [null, "none"],
    [" ABOUT ", "about"],
    ["Team", "team"],
    ["none", "none"],
  ])("normalizes visibility %s to %s", (source, expected) => {
    expect(parseMemberVisibility(source)).toBe(expected);
  });

  test("rejects an unknown public visibility", () => {
    expect(() => parseMemberVisibility("homepage")).toThrowError(
      "Public visibility must be About + Team, Team Only or Not Displayed",
    );
    try {
      parseMemberVisibility("homepage");
    } catch (error) {
      expect(error).toMatchObject({ status: 422 });
    }
  });

  test("rejects a blank public visibility instead of silently changing it", () => {
    expect(() => parseMemberVisibility("")).toThrowError(
      "Public visibility must be About + Team, Team Only or Not Displayed",
    );
  });

  test("requires an explicit replacement when the About Page already has eight other members", async () => {
    mockedRows.mockResolvedValueOnce(memberRows([1, 2, 3, 4, 5, 6, 7, 8]));

    await expect(validateMemberVisibility(9, "about")).rejects.toMatchObject({
      status: 409,
      message: "The About Page already has eight members. Select an About member to move to Team Only.",
    });
  });

  test("accepts a replacement that is currently on the About Page", async () => {
    mockedRows.mockResolvedValueOnce(memberRows([1, 2, 3, 4, 5, 6, 7, 8]));

    await expect(validateMemberVisibility(9, "about", 4)).resolves.toBe("about");
  });

  test("moves an About replacement to Team Only and appends the incoming member", async () => {
    mockedRows
      .mockResolvedValueOnce(memberRows([1, 2, 3, 4, 5, 6, 7, 8]))
      .mockResolvedValueOnce(memberRows([1, 2, 3, 4, 5, 6, 7, 8]))
      .mockResolvedValueOnce(memberRows([10]));

    await setMemberVisibility(9, "about", 4);

    const statements = mockedExecuteBatch.mock.calls[0][0] as SqlStatement[];
    const aboutUpdates = statements.filter((statement) => statement.sql.includes("show_on_about = 1"));
    const teamOnlyUpdates = statements.filter((statement) => statement.sql.includes("show_on_about = 0, show_on_team = 1"));

    expect(aboutUpdates.map((statement) => statement.args)).toEqual([
      [1, 1], [2, 2], [3, 3], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9],
    ]);
    expect(teamOnlyUpdates.map((statement) => statement.args)).toEqual([
      [1, 10], [2, 4],
    ]);
  });

  test.each([
    ["not-an-array"],
    [[1, 1]],
    [[1, 2.5]],
    [[0, 1]],
  ])("rejects an invalid ordered list before any database read", async (requestedIds) => {
    await expect(reorderMemberList("about", requestedIds)).rejects.toMatchObject({ status: 422 });
    expect(mockedRows).not.toHaveBeenCalled();
    expect(mockedExecuteBatch).not.toHaveBeenCalled();
  });

  test("rejects stale reordered membership lists", async () => {
    mockedRows
      .mockResolvedValueOnce(memberRows([1, 2, 3]))
      .mockResolvedValueOnce(memberRows([4]));

    await expect(reorderMemberList("about", [1, 2, 5])).rejects.toMatchObject({
      status: 409,
      message: "The public member list changed. Refresh it before reordering.",
    });
    expect(mockedExecuteBatch).not.toHaveBeenCalled();
  });

  test("persists the requested order while leaving the other list unchanged", async () => {
    mockedRows
      .mockResolvedValueOnce(memberRows([1, 2, 3]))
      .mockResolvedValueOnce(memberRows([4]));

    await reorderMemberList("about", [3, 2, 1]);

    const statements = mockedExecuteBatch.mock.calls[0][0] as SqlStatement[];
    const aboutUpdates = statements.filter((statement) => statement.sql.includes("show_on_about = 1"));
    const teamOnlyUpdates = statements.filter((statement) => statement.sql.includes("show_on_about = 0, show_on_team = 1"));

    expect(aboutUpdates.map((statement) => statement.args)).toEqual([[1, 3], [2, 2], [3, 1]]);
    expect(teamOnlyUpdates.map((statement) => statement.args)).toEqual([[1, 4]]);
  });

  test("never permits more than eight About Page members", async () => {
    mockedRows
      .mockResolvedValueOnce(memberRows([1, 2, 3, 4, 5, 6, 7, 8, 9]))
      .mockResolvedValueOnce(memberRows([]));

    await expect(reorderMemberList("about", [9, 8, 7, 6, 5, 4, 3, 2, 1])).rejects.toMatchObject({
      status: 409,
      message: "The About Page can display no more than eight members",
    });
    expect(mockedExecuteBatch).not.toHaveBeenCalled();
  });
});
