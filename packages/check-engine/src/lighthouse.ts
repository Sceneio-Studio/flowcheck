import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { lighthouseCheckConfigSchema } from "@flowcheck/shared";
import { startSsrfProxy } from "./proxy.js";
import { validateTarget } from "./ssrf.js";
import type { RunningSsrfProxy } from "./proxy.js";
import type { CheckResult } from "./types.js";

export interface LighthouseCheckInput {
  url: string;
  config?: Record<string, unknown>;
  allowPrivate?: boolean;
  /** Path to a Chrome/Chromium binary. Falls back to Playwright's Chromium. */
  chromePath?: string;
}

const CATEGORY_MAP: Record<string, string> = {
  performance: "performance",
  accessibility: "accessibility",
  "best-practices": "best-practices",
  seo: "seo",
};

const KEY_AUDITS = [
  "first-contentful-paint",
  "largest-contentful-paint",
  "total-blocking-time",
  "cumulative-layout-shift",
  "speed-index",
  "interactive",
] as const;

async function stopProcess(process: ChildProcess | undefined): Promise<void> {
  if (!process || process.exitCode !== null || process.signalCode !== null) return;
  process.kill("SIGTERM");
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      process.kill("SIGKILL");
      resolve();
    }, 3000);
    process.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/** Start Chromium with a real DevTools endpoint and return its ws URL. */
async function launchDevTools(
  chromePath: string,
  proxyUrl: string,
): Promise<{ process: ChildProcess; wsEndpoint: string; profileDir: string }> {
  const profileDir = await fs.mkdtemp(path.join(os.tmpdir(), "flowcheck-lighthouse-"));
  const child = spawn(
    chromePath,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--remote-debugging-port=0",
      "--remote-allow-origins=*",
      `--user-data-dir=${profileDir}`,
      `--proxy-server=${proxyUrl}`,
      "--proxy-bypass-list=<-loopback>",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  return await new Promise((resolve, reject) => {
    let stderr = "";
    const timeout = setTimeout(() => {
      void stopProcess(child).finally(() =>
        reject(new Error("Timed out waiting for Chromium DevTools endpoint")),
      );
    }, 20_000);
    const finish = (error?: Error, wsEndpoint?: string) => {
      clearTimeout(timeout);
      child.stderr?.off("data", onData);
      child.off("exit", onExit);
      child.off("error", onError);
      if (error) {
        void stopProcess(child).finally(() => reject(error));
      } else if (wsEndpoint) {
        resolve({ process: child, wsEndpoint, profileDir });
      }
    };
    const onData = (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
      const match = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match?.[1]) finish(undefined, match[1]);
    };
    const onExit = (code: number | null, signal: NodeJS.Signals | null) =>
      finish(
        new Error(
          `Chromium exited before DevTools was ready (code=${code}, signal=${signal ?? "none"}): ${stderr.slice(-1000)}`,
        ),
      );
    const onError = (error: Error) => finish(new Error(`Could not launch Chromium: ${error.message}`));
    child.stderr?.on("data", onData);
    child.once("exit", onExit);
    child.once("error", onError);
  });
}

/**
 * Runs a real Lighthouse audit against a managed headless Chromium process.
 * Only metrics returned by Lighthouse are reported; unavailable browser or
 * audit dependencies produce a failed result rather than invented scores.
 */
export async function runLighthouseCheck(input: LighthouseCheckInput): Promise<CheckResult> {
  const started = Date.now();
  const config = lighthouseCheckConfigSchema.parse(input.config ?? {});
  let child: ChildProcess | undefined;
  let proxy: RunningSsrfProxy | undefined;
  let profileDir: string | undefined;
  try {
    await validateTarget(input.url, { allowPrivate: input.allowPrivate });
    proxy = await startSsrfProxy({ allowPrivate: input.allowPrivate });
    const chromePath = input.chromePath || process.env.CHROMIUM_EXECUTABLE_PATH || chromium.executablePath();
    const launched = await launchDevTools(chromePath, proxy.url);
    child = launched.process;
    profileDir = launched.profileDir;
    const debugPort = new URL(launched.wsEndpoint).port;
    if (!debugPort) throw new Error("Could not determine Chromium debugging port");

    const lighthouseModule = await import("lighthouse");
    const lighthouse = (lighthouseModule as { default?: unknown }).default ?? lighthouseModule;
    const runLighthouse = lighthouse as (
      url: string,
      options?: Record<string, unknown>,
      config?: Record<string, unknown>,
    ) => Promise<{ lhr: Record<string, any> }>;
    const categories = config.onlyCategories
      .map((category) => CATEGORY_MAP[category])
      .filter((category): category is string => Boolean(category));
    const result = await runLighthouse(input.url, {
      port: Number(debugPort),
      output: "json",
      onlyCategories: categories,
      formFactor: config.formFactor,
      screenEmulation: {
        mobile: config.formFactor === "mobile",
        width: config.formFactor === "mobile" ? 412 : 1350,
        height: config.formFactor === "mobile" ? 915 : 940,
        deviceScaleFactor: config.formFactor === "mobile" ? 2.625 : 1,
        disabled: false,
      },
      throttlingMethod: "simulate",
    });

    const lhr = result.lhr;
    const scores: Record<string, number | null> = {};
    for (const category of categories) {
      const score = lhr.categories?.[category]?.score;
      scores[category] = typeof score === "number" ? Math.round(score * 100) : null;
    }
    const audits: Record<string, unknown> = {};
    for (const auditId of KEY_AUDITS) {
      const audit = lhr.audits?.[auditId];
      if (audit) {
        audits[auditId] = {
          displayValue: audit.displayValue ?? null,
          numericValue: typeof audit.numericValue === "number" ? audit.numericValue : null,
          score: typeof audit.score === "number" ? audit.score : null,
        };
      }
    }
    const failedAudits = Object.entries(lhr.audits ?? {})
      .filter(([, audit]) => audit && typeof audit === "object" && (audit as { score?: unknown }).score === 0)
      .map(([id]) => id)
      .slice(0, 50);

    return {
      checkName: "lighthouse",
      status: "passed",
      message: `Lighthouse audit completed (${config.formFactor})`,
      details: {
        formFactor: config.formFactor,
        scores,
        audits,
        failedAuditIds: failedAudits,
        finalUrl: lhr.finalDisplayedUrl ?? input.url,
        fetchTime: lhr.fetchTime ?? null,
      },
      durationMs: Date.now() - started,
    };
  } catch (error) {
    return {
      checkName: "lighthouse",
      status: "failed",
      message: `Lighthouse audit failed: ${error instanceof Error ? error.message : "unknown error"}`,
      details: { error: error instanceof Error ? error.name : "UnknownError" },
      durationMs: Date.now() - started,
    };
  } finally {
    await stopProcess(child);
    await proxy?.close().catch(() => undefined);
    if (profileDir) await fs.rm(profileDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
