import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../../backend/vercel/database", () => ({
  execute: vi.fn(),
  firstRow: vi.fn(),
  rows: vi.fn(),
  stringValue: (value: unknown) => String(value ?? ""),
}));
vi.mock("../../backend/vercel/security", () => ({
  authorizePermission: vi.fn(),
  requirePermission: vi.fn((user) => user),
}));

import { execute, firstRow } from "../../backend/vercel/database";
import { handleAdminEmailRoutes } from "../../backend/vercel/adminEmailRoutes";
import { authorizePermission } from "../../backend/vercel/security";

const mockedAuthorize = vi.mocked(authorizePermission);
const mockedFirstRow = vi.mocked(firstRow);
const mockedExecute = vi.mocked(execute);

describe("fixed E-mail workflow identity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedAuthorize.mockResolvedValue({
      id: 1, username: "sa@example.test", full_name: "Primary SA",
      roles: [], permissions: [], approval_scopes: [], session_id: "session",
      is_super_admin: true, is_master_admin: true,
    } as never);
  });

  test("cannot disguise a mandatory onboarding template as a configurable workflow", async () => {
    mockedFirstRow.mockResolvedValueOnce({
      id: 7,
      message_type: "admin_access_invitation",
      subject: "Set up your access",
      content: "Invitation",
    } as never);
    const request = new Request("https://example.test/api/admin/email-messages/7", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message_type: "general",
        subject: "Received for {full_name}",
        content: "Registration E-mail: {email}\nDescription: {description}",
        is_active: false,
        send_automatically: false,
        delay_minutes: 0,
        renewal_notice_days: 30,
        renewal_frequency_days: 3,
      }),
    });

    await expect(handleAdminEmailRoutes(request, "admin/email-messages/7"))
      .rejects.toMatchObject({ status: 422, message: "The fixed E-mail workflow type cannot be changed" });
    expect(mockedExecute).not.toHaveBeenCalled();
  });
});
