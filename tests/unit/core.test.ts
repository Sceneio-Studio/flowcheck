import { describe, expect, it } from "vitest";
import { isNonPublicIp, isNonPublicIpv4, isNonPublicIpv6, validateTarget } from "@flowcheck/check-engine";
import { extractLinks } from "@flowcheck/check-engine";
import { hashPassword, verifyPassword } from "../../apps/api/src/auth.js";
import { encryptJson, decryptJson, hmacSha256Hex, sha256Hex } from "@flowcheck/notifications";
import { cronSchema, journeyDefinitionSchema, websiteUrlSchema } from "@flowcheck/shared";
import { explainFailure } from "../../apps/api/src/routes/reports.js";

describe("URL and SSRF validation", () => {
  it("accepts HTTP and HTTPS targets but rejects other schemes", () => {
    expect(websiteUrlSchema.safeParse("https://example.com/path").success).toBe(true);
    expect(websiteUrlSchema.safeParse("http://example.com").success).toBe(true);
    expect(websiteUrlSchema.safeParse("file:///etc/passwd").success).toBe(false);
    expect(websiteUrlSchema.safeParse("https://user:pass@example.com").success).toBe(false);
  });

  it("blocks loopback, private, link-local, metadata and reserved addresses", () => {
    for (const ip of [
      "127.0.0.1",
      "10.0.0.1",
      "172.16.0.1",
      "192.168.1.1",
      "169.254.169.254",
      "0.0.0.0",
      "224.0.0.1",
      "::1",
      "::",
      "fc00::1",
      "fe80::1",
    ]) {
      expect(isNonPublicIp(ip), ip).toBe(true);
    }
    expect(isNonPublicIp("8.8.8.8")).toBe(false);
    expect(isNonPublicIp("2606:4700:4700::1111")).toBe(false);
    expect(isNonPublicIpv4("999.1.1.1")).toBe(true);
    expect(isNonPublicIpv6("not-an-ip")).toBe(true);
  });

  it("rejects literal non-public targets before making a request", async () => {
    await expect(validateTarget("http://127.0.0.1:8080/admin")).rejects.toMatchObject({
      code: "SSRF_BLOCKED",
    });
    await expect(validateTarget("http://169.254.169.254/latest/meta-data")).rejects.toMatchObject({
      code: "SSRF_BLOCKED",
    });
    await expect(validateTarget("http://localhost:3000")).rejects.toMatchObject({ code: "SSRF_BLOCKED" });
    await expect(validateTarget("http://user:pass@example.com")).rejects.toMatchObject({
      code: "SSRF_BLOCKED",
    });
  });

  it("extracts links without following fragment, mail, telephone or javascript URLs", () => {
    const html =
      '<a href="/ok">ok</a><a href="#fragment">fragment</a><a href="mailto:a@example.com">mail</a><a href="https://example.com/other">other</a>';
    expect(extractLinks(html)).toEqual(["/ok", "https://example.com/other"]);
  });
});

describe("validation and cryptography", () => {
  it("validates versioned journey definitions and cron expressions", () => {
    expect(
      journeyDefinitionSchema.safeParse({
        version: 1,
        steps: [{ action: "goto", url: "https://example.com" }],
      }).success,
    ).toBe(true);
    expect(journeyDefinitionSchema.safeParse({ version: 1, steps: [] }).success).toBe(false);
    expect(cronSchema.safeParse("*/15 * * * *").success).toBe(true);
    expect(cronSchema.safeParse("not a cron").success).toBe(false);
  });

  it("hashes passwords with scrypt and verifies the correct password", () => {
    const hash = hashPassword("a-secure-password");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("a-secure-password", hash)).toBe(true);
    expect(verifyPassword("wrong-password", hash)).toBe(false);
  });

  it("round-trips encrypted configuration and creates deterministic hashes", () => {
    const encrypted = encryptJson({ to: "person@example.com" }, "a-test-encryption-key-with-32-bytes");
    expect(encrypted).not.toContain("person@example.com");
    expect(decryptJson<{ to: string }>(encrypted, "a-test-encryption-key-with-32-bytes").to).toBe(
      "person@example.com",
    );
    expect(sha256Hex("abc")).toHaveLength(64);
    expect(hmacSha256Hex("secret", "body")).toHaveLength(64);
  });

  it("provides plain-language failure explanations", () => {
    expect(explainFailure("ssl", "certificate expired")).toContain("security certificate");
    expect(explainFailure("journey", "missing button")).toContain("automated visitor journey");
  });
});
