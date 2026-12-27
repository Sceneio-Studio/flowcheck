import tls from "node:tls";
import { sslCheckConfigSchema } from "@flowcheck/shared";
import { validateTarget } from "./ssrf.js";
import type { CheckResult } from "./types.js";

export interface SslCheckInput {
  url: string;
  config?: Record<string, unknown>;
  allowPrivate?: boolean;
  /**
   * Only for controlled test fixtures with self-signed certificates.
   * Production checks must keep this false (default).
   */
  allowSelfSigned?: boolean;
}

/** TLS certificate check: validity, expiry, issuer, SAN coverage. */
export async function runSslCheck(input: SslCheckInput): Promise<CheckResult> {
  const started = Date.now();
  const config = sslCheckConfigSchema.parse(input.config ?? {});
  let url: URL;
  try {
    url = new URL(input.url);
  } catch {
    return {
      checkName: "ssl",
      status: "failed",
      message: "Invalid URL",
      details: {},
      durationMs: Date.now() - started,
    };
  }
  if (url.protocol !== "https:") {
    return {
      checkName: "ssl",
      status: "warning",
      message: "Target does not use HTTPS — no certificate to check",
      details: { protocol: url.protocol },
      durationMs: Date.now() - started,
    };
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  let validatedTarget: Awaited<ReturnType<typeof validateTarget>> | undefined;
  try {
    // Reuse SSRF validation so we never TLS-connect to private addresses.
    validatedTarget = await validateTarget(input.url, { allowPrivate: input.allowPrivate });
  } catch (error) {
    return {
      checkName: "ssl",
      status: "failed",
      message: error instanceof Error ? error.message : "Target validation failed",
      details: {},
      durationMs: Date.now() - started,
    };
  }

  const port = url.port ? Number(url.port) : 443;
  const pinnedAddress = validatedTarget?.addresses[0];
  if (!pinnedAddress) {
    return {
      checkName: "ssl",
      status: "failed",
      message: "Target validation returned no address",
      details: {},
      durationMs: Date.now() - started,
    };
  }
  return new Promise<CheckResult>((resolve) => {
    const socket = tls.connect(
      {
        // Connect to the validated address while retaining the original
        // hostname for SNI and certificate verification (DNS pinning).
        host: pinnedAddress,
        port,
        servername: hostname,
        rejectUnauthorized: !input.allowSelfSigned,
        timeout: 10000,
      },
      () => {
        const cert = socket.getPeerCertificate(true);
        const validFrom = cert.valid_from ? new Date(cert.valid_from) : null;
        const validTo = cert.valid_to ? new Date(cert.valid_to) : null;
        const daysUntilExpiry = validTo ? Math.floor((validTo.getTime() - Date.now()) / 86400000) : null;
        const subjectAltNames = (cert.subjectaltname ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const coversHost =
          subjectAltNames.length === 0 ||
          subjectAltNames.some((san) => {
            const name = san.replace(/^DNS:/, "").toLowerCase();
            if (name === hostname.toLowerCase()) return true;
            if (name.startsWith("*.")) return hostname.toLowerCase().endsWith(name.slice(1));
            return false;
          });
        socket.end();
        const expired = daysUntilExpiry !== null && daysUntilExpiry < 0;
        const expiringSoon =
          daysUntilExpiry !== null && daysUntilExpiry >= 0 && daysUntilExpiry <= config.warnDays;
        resolve({
          checkName: "ssl",
          status: expired || !coversHost ? "failed" : expiringSoon ? "warning" : "passed",
          message: expired
            ? "Certificate has expired"
            : !coversHost
              ? "Certificate does not cover this hostname"
              : expiringSoon
                ? `Certificate expires in ${daysUntilExpiry} days`
                : `Certificate valid, expires in ${daysUntilExpiry} days`,
          details: {
            issuer: cert.issuer?.O ?? cert.issuer?.CN ?? null,
            subject: cert.subject?.CN ?? null,
            validFrom: validFrom?.toISOString() ?? null,
            validTo: validTo?.toISOString() ?? null,
            daysUntilExpiry,
            subjectAltNames,
            authorized: socket.authorized,
            authorizationError: socket.authorizationError ?? null,
          },
          durationMs: Date.now() - started,
        });
      },
    );
    socket.on("error", (error) => {
      resolve({
        checkName: "ssl",
        status: "failed",
        message: `TLS connection failed: ${error.message}`,
        details: { error: error.message },
        durationMs: Date.now() - started,
      });
    });
  });
}
