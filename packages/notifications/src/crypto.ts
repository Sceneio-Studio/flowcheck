import crypto from "node:crypto";

/**
 * AES-256-GCM helpers for encrypting sensitive configuration at rest
 * (webhook secrets, test credentials). The key comes from ENCRYPTION_KEY
 * (base64-encoded 32 bytes, or any string which is hashed to 32 bytes).
 */
function deriveKey(encryptionKey: string): Buffer {
  const raw = Buffer.from(encryptionKey, "base64");
  if (raw.length === 32) return raw;
  return crypto.createHash("sha256").update(encryptionKey).digest();
}

export function encryptJson(value: unknown, encryptionKey: string): string {
  const key = deriveKey(encryptionKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(value), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64"), tag.toString("base64"), ciphertext.toString("base64")].join(":");
}

export function decryptJson<T = unknown>(payload: string, encryptionKey: string): T {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Unsupported encrypted payload format");
  }
  const [, ivB64, tagB64, dataB64] = parts as [string, string, string, string];
  const key = deriveKey(encryptionKey);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const plaintext = Buffer.concat([decipher.update(Buffer.from(dataB64, "base64")), decipher.final()]);
  return JSON.parse(plaintext.toString("utf8")) as T;
}

/** SHA-256 hex digest — for API keys, session tokens, share tokens. */
export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/** HMAC-SHA256 hex digest — for webhook signatures. */
export function hmacSha256Hex(secret: string, value: string): string {
  return crypto.createHmac("sha256", secret).update(value).digest("hex");
}

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
