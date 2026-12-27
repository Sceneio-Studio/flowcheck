import nodemailer from "nodemailer";
import { safeFetch } from "@flowcheck/check-engine";
import { hmacSha256Hex } from "./crypto.js";

export interface NotificationPayload {
  event: "failure" | "recovery" | "scheduled_report";
  websiteName: string;
  websiteUrl: string;
  executionId: string;
  status: string;
  message: string;
  occurredAt: string;
}

export interface DeliveryOutcome {
  ok: boolean;
  responseCode: number | null;
  errorMessage: string | null;
}

export interface EmailConfig {
  to: string;
}

export interface WebhookConfig {
  url: string;
  secret?: string;
}

export interface WebhookDeliveryOptions {
  /** Enable only for an explicitly approved private test network. */
  allowPrivate?: boolean;
}

export interface SmtpSettings {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
}

/** Send an alert email via SMTP. Fails honestly when SMTP is unconfigured. */
export async function sendEmail(
  config: EmailConfig,
  payload: NotificationPayload,
  smtp: SmtpSettings,
): Promise<DeliveryOutcome> {
  if (!smtp.host) {
    return { ok: false, responseCode: null, errorMessage: "SMTP is not configured (SMTP_HOST is empty)" };
  }
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
  });
  const subject =
    payload.event === "failure"
      ? `[FlowCheck] ${payload.websiteName} check failed`
      : payload.event === "recovery"
        ? `[FlowCheck] ${payload.websiteName} recovered`
        : `[FlowCheck] ${payload.websiteName} scheduled report`;
  const text = [
    `Website: ${payload.websiteName} (${payload.websiteUrl})`,
    `Event: ${payload.event}`,
    `Status: ${payload.status}`,
    `Detail: ${payload.message}`,
    `Execution: ${payload.executionId}`,
    `Time: ${payload.occurredAt}`,
  ].join("\n");
  try {
    const info = await transport.sendMail({ from: smtp.from, to: config.to, subject, text });
    const code = info.response ? Number(info.response.split(" ")[0]) : null;
    return { ok: true, responseCode: Number.isFinite(code) ? code : null, errorMessage: null };
  } catch (error) {
    return {
      ok: false,
      responseCode: null,
      errorMessage: error instanceof Error ? error.message : "email send failed",
    };
  }
}

/**
 * POST a JSON alert to a webhook URL, signed with HMAC-SHA256 when a
 * secret is configured (header: X-FlowCheck-Signature: sha256=<hex>).
 * By default delivery uses safeFetch with DNS pinning and does not follow
 * redirects, preventing signed payload replay. The optional transport is an explicit test/custom-integration
 * hook; production callers should not supply a raw fetch implementation.
 */
export async function sendWebhook(
  config: WebhookConfig,
  payload: NotificationPayload,
  fetchImpl?: typeof fetch,
  options: WebhookDeliveryOptions = {},
): Promise<DeliveryOutcome> {
  const body = JSON.stringify(payload);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "FlowCheck/0.1",
  };
  if (config.secret) {
    headers["X-FlowCheck-Signature"] = `sha256=${hmacSha256Hex(config.secret, body)}`;
  }
  try {
    const init: RequestInit = {
      method: "POST",
      headers,
      body,
      signal: AbortSignal.timeout(10000),
    };
    const res = fetchImpl
      ? await fetchImpl(config.url, init)
      : await safeFetch(config.url, {
          method: "POST",
          headers,
          body,
          timeoutMs: 10000,
          maxRedirects: 0,
          allowPrivate: options.allowPrivate,
        });
    const ok = res.status >= 200 && res.status < 300;
    return {
      ok,
      responseCode: res.status,
      errorMessage: ok ? null : `Webhook responded with HTTP ${res.status}`,
    };
  } catch (error) {
    return {
      ok: false,
      responseCode: null,
      errorMessage: error instanceof Error ? error.message : "webhook delivery failed",
    };
  }
}
