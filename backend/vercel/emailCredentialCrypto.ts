import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
} from "node:crypto";
import { ApiError } from "./http";

const placeholder = "replace-this-with-a-long-random-value";
const currentSecret = () => {
  const dedicated = process.env.EMAIL_CREDENTIAL_ENCRYPTION_KEY?.trim() ?? "";
  if (dedicated) {
    if (dedicated === placeholder || dedicated.length < 32) {
      throw new ApiError(503, "EMAIL_CREDENTIAL_ENCRYPTION_KEY must be a high-entropy value of at least 32 characters");
    }
    return dedicated;
  }
  return process.env.TOKEN_SECRET?.trim() ?? "";
};

const encryptionSecrets = () => {
  const current = currentSecret();
  if (!current || current === placeholder) {
    throw new ApiError(503, "E-mail credential encryption is not configured");
  }
  const previous = (process.env.EMAIL_CREDENTIAL_ENCRYPTION_PREVIOUS_KEYS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value && value !== placeholder);
  return [...new Set([current, ...previous])];
};

const legacyAesKey = (secret: string) => createHash("sha256").update(secret).digest();
const masterKey = (secret: string) => createHash("sha256").update(`gnsrl-email-master:${secret}`).digest();
const labelledKey = (secret: string, label: "aes-v2" | "fingerprint-v1") => createHmac(
  "sha256",
  masterKey(secret),
).update(`gnsrl-email-subkey:${label}`).digest();
const keyId = (secret: string) => createHash("sha256").update(`gnsrl-email-key:${secret}`).digest("hex").slice(0, 16);
const aad = (version: "v1" | "v2", id = "") => Buffer.from(
  version === "v1" ? "gnsrl-email-delivery-credential:v1" : `gnsrl-email-delivery-credential:v2:${id}`,
  "utf8",
);

export const encryptEmailCredential = (credential: string) => {
  const secret = encryptionSecrets()[0];
  const id = keyId(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", labelledKey(secret, "aes-v2"), iv);
  cipher.setAAD(aad("v2", id));
  const encrypted = Buffer.concat([cipher.update(credential, "utf8"), cipher.final()]);
  return ["v2", id, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
};

const decryptWith = (
  secret: string,
  version: "v1" | "v2",
  id: string,
  iv: string,
  tag: string,
  encrypted: string,
) => {
  try {
    const key = version === "v1" ? legacyAesKey(secret) : labelledKey(secret, "aes-v2");
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
    decipher.setAAD(aad(version, id));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(encrypted, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return undefined;
  }
};

export const decryptEmailCredential = (envelope: string) => {
  const parts = envelope.split(".");
  const version = parts[0];
  const id = version === "v2" ? parts[1] : "";
  const [iv, tag, encrypted] = version === "v2" ? parts.slice(2) : parts.slice(1);
  if ((version !== "v1" && version !== "v2") || !iv || !tag || !encrypted) {
    throw new ApiError(503, "The saved E-mail credential cannot be decrypted");
  }
  const candidates = encryptionSecrets().filter((secret) => version === "v1" || keyId(secret) === id);
  for (const secret of candidates) {
    const decrypted = decryptWith(secret, version, id, iv, tag, encrypted);
    if (decrypted !== undefined) return decrypted;
  }
  throw new ApiError(503, "The saved E-mail credential cannot be decrypted");
};

/** A keyed digest binds verification to the credential without storing a guessable plain hash. */
export const emailCredentialFingerprint = (canonicalConfiguration: string) => createHmac(
  "sha256",
  labelledKey(encryptionSecrets()[0], "fingerprint-v1"),
).update(canonicalConfiguration).digest("hex");
