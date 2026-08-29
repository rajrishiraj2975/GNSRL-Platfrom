import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock("node:dns/promises", () => ({ lookup: mocks.lookup }));

import {
  isPublicNetworkAddress,
  resolvePublicSmtpAddress,
} from "../../backend/vercel/smtpNetworkSafety";

describe("Custom SMTP network safety", () => {
  beforeEach(() => vi.clearAllMocks());

  test("recognizes public addresses and rejects private, metadata and reserved ranges", () => {
    expect(isPublicNetworkAddress("8.8.8.8")).toBe(true);
    expect(isPublicNetworkAddress("2606:4700:4700::1111")).toBe(true);
    for (const address of [
      "127.0.0.1", "10.0.0.8", "169.254.169.254", "192.168.1.1",
      "198.51.100.4", "::1", "fc00::1", "fe80::1", "2001:db8::1",
    ]) expect(isPublicNetworkAddress(address)).toBe(false);
  });

  test("pins a custom hostname only after every DNS result is public", async () => {
    mocks.lookup.mockResolvedValueOnce([
      { address: "2606:4700:4700::1111", family: 6 },
      { address: "8.8.8.8", family: 4 },
    ]);
    await expect(resolvePublicSmtpAddress("smtp.vendor-mail.com")).resolves.toBe("8.8.8.8");
    expect(mocks.lookup).toHaveBeenCalledWith("smtp.vendor-mail.com", { all: true, verbatim: true });
  });

  test("rejects mixed public/private DNS answers and resolver failures", async () => {
    mocks.lookup.mockResolvedValueOnce([
      { address: "8.8.8.8", family: 4 },
      { address: "169.254.169.254", family: 4 },
    ]);
    await expect(resolvePublicSmtpAddress("smtp.vendor-mail.com")).rejects.toThrow("only to public");
    mocks.lookup.mockRejectedValueOnce(new Error("resolver included raw details"));
    await expect(resolvePublicSmtpAddress("smtp.vendor-mail.com")).rejects.toThrow("could not be resolved");
  });
});
