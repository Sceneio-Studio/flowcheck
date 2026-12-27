import type { ResultStatus } from "@flowcheck/shared";

/** Normalized result produced by every check. Persisted as-is. */
export interface CheckResult {
  checkName: string;
  status: ResultStatus;
  message: string;
  details: Record<string, unknown>;
  durationMs: number;
}

export interface SafeFetchOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  maxRedirects?: number;
  /** Allow private/loopback targets (self-hosted test networks only). */
  allowPrivate?: boolean;
  userAgent?: string;
}

export interface SafeFetchResponse {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: string;
  finalUrl: string;
  redirectChain: string[];
  durationMs: number;
}

export class SsrfBlockedError extends Error {
  readonly code = "SSRF_BLOCKED";
  constructor(message: string) {
    super(message);
    this.name = "SsrfBlockedError";
  }
}

export class CheckTimeoutError extends Error {
  readonly code = "CHECK_TIMEOUT";
  constructor(message: string) {
    super(message);
    this.name = "CheckTimeoutError";
  }
}
