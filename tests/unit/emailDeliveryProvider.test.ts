import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  configured: vi.fn(),
  createTransport: vi.fn(),
  resolvePublic: vi.fn(),
}));

vi.mock("../../backend/vercel/emailDeliverySettings", () => ({
  configuredEmailDelivery: mocks.configured,
}));
vi.mock("../../backend/vercel/smtpNetworkSafety", () => ({
  resolvePublicSmtpAddress: mocks.resolvePublic,
}));
vi.mock("nodemailer", () => ({
  default: { createTransport: mocks.createTransport },
}));

import {
  sendProviderEmail,
  verifyConfiguredEmailProvider,
} from "../../backend/vercel/emailDeliveryProvider";

const message = {
  sender: "GNSRL <mail@example.com>",
  recipient: "member@example.com",
  subject: "Subject",
  content: "Body",
  idempotencyKey: "stable-delivery-key",
  replyTo: "support@example.com",
};

describe("E-mail delivery provider dispatch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolvePublic.mockResolvedValue("8.8.8.8");
  });

  afterEach(() => vi.unstubAllGlobals());

  test("sends Resend mail with the durable delivery idempotency key", async () => {
    mocks.configured.mockResolvedValue({
      provider: "resend", host: "", port: 443, security: "tls",
      username: "", credential: "re_saved_key",
    });
    const fetchMock = vi.fn(async () => Response.json({ id: "resend-message-123" }, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(sendProviderEmail(message)).resolves.toEqual({
      provider: "resend", messageId: "resend-message-123",
    });

    expect(fetchMock).toHaveBeenCalledWith("https://api.resend.com/emails", expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({
        Authorization: "Bearer re_saved_key",
        "Idempotency-Key": "stable-delivery-key",
      }),
    }));
  });

  test("uses STARTTLS for hosted SMTP and a stable Message-ID", async () => {
    mocks.configured.mockResolvedValue({
      provider: "gmail", host: "smtp.gmail.com", port: 587, security: "starttls",
      username: "mailbox@gmail.com", credential: "app-password",
    });
    const transport = {
      sendMail: vi.fn(async () => ({ accepted: ["member@example.com"] })),
      close: vi.fn(),
    };
    mocks.createTransport.mockReturnValue(transport);

    await expect(sendProviderEmail(message)).resolves.toEqual({
      provider: "gmail", messageId: expect.stringMatching(/^<gnsrl-[a-f0-9]{64}@/),
    });

    expect(mocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: "smtp.gmail.com", port: 587, secure: false, requireTLS: true,
      tls: expect.objectContaining({ minVersion: "TLSv1.2", rejectUnauthorized: true }),
    }));
    expect(transport.sendMail).toHaveBeenCalledWith(expect.objectContaining({
      to: "member@example.com", messageId: expect.stringMatching(/^<gnsrl-[a-f0-9]{64}@/),
      disableFileAccess: true, disableUrlAccess: true,
    }));
    expect(transport.close).toHaveBeenCalledOnce();
  });

  test("pins Custom SMTP to its validated public address while preserving TLS server name", async () => {
    mocks.configured.mockResolvedValue({
      provider: "custom_smtp", host: "smtp.vendor-mail.com", port: 465, security: "tls",
      username: "provider-user", credential: "password",
    });
    const transport = {
      sendMail: vi.fn(async () => ({ accepted: ["member@example.com"] })),
      close: vi.fn(),
    };
    mocks.createTransport.mockReturnValue(transport);

    await sendProviderEmail(message);

    expect(mocks.resolvePublic).toHaveBeenCalledWith("smtp.vendor-mail.com");
    expect(mocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: "8.8.8.8", secure: true,
      tls: expect.objectContaining({ servername: "smtp.vendor-mail.com" }),
    }));
  });

  test("verifies SMTP authentication without sending a message", async () => {
    mocks.configured.mockResolvedValue({
      provider: "outlook", host: "smtp-mail.outlook.com", port: 587, security: "starttls",
      username: "mailbox@outlook.com", credential: "password",
    });
    const transport = { verify: vi.fn(async () => true), sendMail: vi.fn(), close: vi.fn() };
    mocks.createTransport.mockReturnValue(transport);

    await expect(verifyConfiguredEmailProvider()).resolves.toBe("outlook");

    expect(transport.verify).toHaveBeenCalledOnce();
    expect(transport.sendMail).not.toHaveBeenCalled();
    expect(transport.close).toHaveBeenCalledOnce();
  });

  test("validates a Resend key without requiring a recipient", async () => {
    mocks.configured.mockResolvedValue({
      provider: "resend", host: "", port: 443, security: "tls",
      username: "", credential: "re_saved_key",
    });
    const transport = { verify: vi.fn(async () => true), sendMail: vi.fn(), close: vi.fn() };
    mocks.createTransport.mockReturnValue(transport);

    await expect(verifyConfiguredEmailProvider()).resolves.toBe("resend");
    expect(mocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: "smtp.resend.com", port: 465, secure: true,
      auth: { user: "resend", pass: "re_saved_key" },
    }));
    expect(transport.verify).toHaveBeenCalledOnce();
    expect(transport.sendMail).not.toHaveBeenCalled();
  });

  test("never surfaces raw SMTP error text or reflected credentials", async () => {
    mocks.configured.mockResolvedValue({
      provider: "gmail", host: "smtp.gmail.com", port: 587, security: "starttls",
      username: "secret-user@gmail.com", credential: "super-secret-app-password",
    });
    const hostile = Object.assign(
      new Error("535 super-secret-app-password for secret-user@gmail.com was rejected"),
      { code: "EAUTH", response: "super-secret-app-password" },
    );
    mocks.createTransport.mockReturnValue({
      sendMail: vi.fn(async () => { throw hostile; }), close: vi.fn(),
    });

    await expect(sendProviderEmail(message)).rejects.toMatchObject({
      message: "SMTP provider did not accept the E-mail (EAUTH)",
    });
    mocks.createTransport.mockReturnValue({
      verify: vi.fn(async () => { throw hostile; }), close: vi.fn(),
    });
    await expect(verifyConfiguredEmailProvider()).rejects.toMatchObject({
      message: "SMTP connection or authentication failed (EAUTH)",
    });
  });
});
