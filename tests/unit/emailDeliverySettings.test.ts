import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Row } from "@libsql/client/web";
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import {
  decryptEmailCredential,
  emailDeliverySettingsView,
  encryptEmailCredential,
  normalizeEmailDeliverySettings,
} from "../../backend/vercel/emailDeliverySettings";

describe("E-mail delivery settings", () => {
  beforeEach(() => {
    vi.stubEnv("EMAIL_CREDENTIAL_ENCRYPTION_KEY", "test-only-credential-key-material");
    vi.stubEnv("RESEND_API_KEY", "");
  });

  afterEach(() => vi.unstubAllEnvs());

  test("writes keyed v2 envelopes and rejects tampering without exposing plaintext", () => {
    const encrypted = encryptEmailCredential("smtp-app-password-1234");

    expect(encrypted).toMatch(/^v2\.[a-f0-9]{16}\./);
    expect(encrypted).not.toContain("smtp-app-password-1234");
    expect(decryptEmailCredential(encrypted)).toBe("smtp-app-password-1234");
    const tamperedParts = encrypted.split(".");
    const tamperedTag = Buffer.from(tamperedParts[3], "base64url");
    tamperedTag[0] ^= 0x01;
    tamperedParts[3] = tamperedTag.toString("base64url");
    const tampered = tamperedParts.join(".");
    expect(() => decryptEmailCredential(tampered)).toThrow("cannot be decrypted");
    vi.stubEnv("EMAIL_CREDENTIAL_ENCRYPTION_KEY", "different-key-material");
    expect(() => decryptEmailCredential(encrypted)).toThrow("at least 32 characters");
  });

  test("decrypts v1 data and supports previous-key rotation followed by rewrap", () => {
    const legacySecret = "legacy-email-key-material-123456789012345";
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", createHash("sha256").update(legacySecret).digest(), iv);
    cipher.setAAD(Buffer.from("gnsrl-email-delivery-credential:v1", "utf8"));
    const ciphertext = Buffer.concat([cipher.update("legacy-password", "utf8"), cipher.final()]);
    const legacyEnvelope = ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join(".");
    vi.stubEnv("EMAIL_CREDENTIAL_ENCRYPTION_KEY", legacySecret);
    expect(decryptEmailCredential(legacyEnvelope)).toBe("legacy-password");

    vi.stubEnv("EMAIL_CREDENTIAL_ENCRYPTION_KEY", "current-email-key-material-12345678901234");
    vi.stubEnv("EMAIL_CREDENTIAL_ENCRYPTION_PREVIOUS_KEYS", legacySecret);
    const rewrapped = encryptEmailCredential(decryptEmailCredential(legacyEnvelope));
    expect(rewrapped).toMatch(/^v2\./);
    vi.stubEnv("EMAIL_CREDENTIAL_ENCRYPTION_PREVIOUS_KEYS", "");
    expect(decryptEmailCredential(rewrapped)).toBe("legacy-password");
    expect(() => decryptEmailCredential(legacyEnvelope)).toThrow("cannot be decrypted");
  });

  test("rotates a production v2 envelope through the explicit previous-key ring", () => {
    const retiredKey = "retired-dedicated-email-key-material-1234567890";
    const currentKey = "current-dedicated-email-key-material-0987654321";
    vi.stubEnv("EMAIL_CREDENTIAL_ENCRYPTION_KEY", retiredKey);
    const retiredEnvelope = encryptEmailCredential("provider-credential");

    vi.stubEnv("EMAIL_CREDENTIAL_ENCRYPTION_KEY", currentKey);
    vi.stubEnv("EMAIL_CREDENTIAL_ENCRYPTION_PREVIOUS_KEYS", retiredKey);
    expect(decryptEmailCredential(retiredEnvelope)).toBe("provider-credential");
    const currentEnvelope = encryptEmailCredential(decryptEmailCredential(retiredEnvelope));
    expect(currentEnvelope.split(".")[1]).not.toBe(retiredEnvelope.split(".")[1]);

    vi.stubEnv("EMAIL_CREDENTIAL_ENCRYPTION_PREVIOUS_KEYS", "");
    expect(decryptEmailCredential(currentEnvelope)).toBe("provider-credential");
    expect(() => decryptEmailCredential(retiredEnvelope)).toThrow("cannot be decrypted");
  });

  test("uses fixed hosted-provider presets instead of client-supplied SMTP fields", () => {
    expect(normalizeEmailDeliverySettings({
      provider: "gmail", smtp_host: "attacker.example.com", smtp_port: 465,
      security: "tls", username: "mailbox@gmail.com", credential: "app-password",
    })).toMatchObject({
      provider: "gmail", host: "smtp.gmail.com", port: 587,
      security: "starttls", username: "mailbox@gmail.com",
    });
    expect(normalizeEmailDeliverySettings({
      provider: "microsoft365", username: "mailbox@example.com", credential: "password",
    })).toMatchObject({ host: "smtp.office365.com", port: 587, security: "starttls" });
  });

  test("accepts only public-looking Custom SMTP hostnames and encrypted transport", () => {
    expect(normalizeEmailDeliverySettings({
      provider: "custom_smtp", smtp_host: "smtp.vendor-mail.com", smtp_port: 465,
      security: "tls", username: "provider-user", credential: "password",
    })).toMatchObject({ host: "smtp.vendor-mail.com", port: 465, security: "tls" });
    expect(() => normalizeEmailDeliverySettings({
      provider: "custom_smtp", smtp_host: "127.0.0.1", smtp_port: 25,
      security: "starttls", username: "provider-user", credential: "password",
    })).toThrow("public DNS hostname");
    expect(() => normalizeEmailDeliverySettings({
      provider: "custom_smtp", smtp_host: "smtp.vendor-mail.com", smtp_port: 25,
      security: "none", username: "provider-user", credential: "password",
    })).toThrow("unencrypted delivery is not supported");
  });

  test("returns only the safe UI contract and recognizes the Resend environment fallback", () => {
    vi.stubEnv("RESEND_API_KEY", "re_environment_fallback");
    const view = emailDeliverySettingsView({
      id: 1, provider: "resend", smtp_host: "", smtp_port: 587,
      smtp_security: "starttls", smtp_username: "", encrypted_credential: "",
      verification_status: "unverified", verified_at: "", verification_error: "",
    } as unknown as Row);

    expect(view).toEqual({
      provider: "resend", smtp_host: "", smtp_port: 587, security: "starttls",
      username: "", credential_configured: true, status: "configured",
      last_verified_at: null, last_error: "",
      has_active_configuration: true, active_provider: "resend",
    });
    expect(JSON.stringify(view)).not.toContain("re_environment_fallback");
    expect(JSON.stringify(view)).not.toContain("encrypted_credential");
  });
});
