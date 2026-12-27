import { httpCheckConfigSchema } from "@flowcheck/shared";
import { safeFetch } from "./ssrf.js";
import type { CheckResult } from "./types.js";

export interface HttpCheckInput {
  url: string;
  config?: Record<string, unknown>;
  allowPrivate?: boolean;
}

/** HTTP availability check: status, timing, redirects, headers. */
export async function runHttpCheck(input: HttpCheckInput): Promise<CheckResult> {
  const started = Date.now();
  const config = httpCheckConfigSchema.parse(input.config ?? {});
  try {
    const res = await safeFetch(input.url, {
      timeoutMs: config.timeoutMs,
      maxRedirects: config.followRedirects ? config.maxRedirects : 0,
      allowPrivate: input.allowPrivate,
    });
    const ok = config.expectedStatuses.includes(res.status);
    const interestingHeaders: Record<string, string> = {};
    for (const name of [
      "server",
      "content-type",
      "cache-control",
      "strict-transport-security",
      "x-powered-by",
    ]) {
      const value = res.headers[name];
      if (value) interestingHeaders[name] = value;
    }
    return {
      checkName: "http",
      status: ok ? "passed" : "failed",
      message: ok
        ? `HTTP ${res.status} in ${res.durationMs}ms`
        : `Expected HTTP ${config.expectedStatuses.join(" or ")}, got ${res.status}`,
      details: {
        status: res.status,
        statusText: res.statusText,
        finalUrl: res.finalUrl,
        redirectChain: res.redirectChain,
        responseTimeMs: res.durationMs,
        headers: interestingHeaders,
        bodyBytes: res.body.length,
      },
      durationMs: Date.now() - started,
    };
  } catch (error) {
    return {
      checkName: "http",
      status: "failed",
      message: error instanceof Error ? error.message : "HTTP check failed",
      details: { error: error instanceof Error ? error.name : "UnknownError" },
      durationMs: Date.now() - started,
    };
  }
}
