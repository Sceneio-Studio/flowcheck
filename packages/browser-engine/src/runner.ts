/**
 * Playwright journey runner. Executes persisted journey definitions in an
 * isolated browser context with tracing, screenshots and structured logs.
 *
 * Safety: journey URLs are pre-validated with the SSRF guard; requests to
 * blocked hostnames are aborted at the routing layer. In production the
 * worker container additionally restricts network egress (see
 * docs/SECURITY.md). Form submissions require explicit opt-in.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser, type Locator, type Page } from "playwright";
import { startSsrfProxy, validateTarget, type RunningSsrfProxy } from "@flowcheck/check-engine";
import type { JourneyStep, Locator as LocatorDef } from "@flowcheck/shared";
import type { JourneyRunResult, RunJourneyOptions, StepResult } from "./types.js";
import { installBrowserRequestGuard } from "./network.js";

async function guardFormInteraction(
  page: Page,
  locator: LocatorDef,
  options: RunJourneyOptions,
): Promise<void> {
  if (options.allowFormSubmission) return;
  const insideForm = await resolveLocator(page, locator)
    .first()
    .evaluate((element) => Boolean(element.closest("form")))
    .catch(() => false);
  if (insideForm) {
    throw new Error(
      "Form interaction blocked: form submission requires an explicitly approved test environment",
    );
  }
}

function resolveLocator(page: Page, locator: LocatorDef): Locator {
  switch (locator.strategy) {
    case "role":
      return locator.name
        ? page.getByRole(locator.role as never, { name: locator.name })
        : page.getByRole(locator.role as never);
    case "label":
      return page.getByLabel(locator.text);
    case "text":
      return page.getByText(locator.text);
    case "placeholder":
      return page.getByPlaceholder(locator.text);
    case "testId":
      return page.getByTestId(locator.testId);
    case "css":
      return page.locator(locator.selector);
  }
}

async function executeStep(
  page: Page,
  step: JourneyStep,
  options: RunJourneyOptions,
  screenshotDir: string,
): Promise<{ message: string; screenshotPath?: string }> {
  switch (step.action) {
    case "goto": {
      const resolved = new URL(step.url, options.baseUrl).toString();
      await validateTarget(resolved, { allowPrivate: options.allowPrivate });
      await page.goto(resolved, { waitUntil: "domcontentloaded" });
      return { message: `Navigated to ${resolved}` };
    }
    case "click": {
      await guardFormInteraction(page, step.locator, options);
      const target = resolveLocator(page, step.locator);
      await target.click({ timeout: 10000 });
      return { message: `Clicked ${describeLocator(step.locator)}` };
    }
    case "fill": {
      await guardFormInteraction(page, step.locator, options);
      await resolveLocator(page, step.locator).fill(step.value, { timeout: 10000 });
      return { message: `Filled ${describeLocator(step.locator)}` };
    }
    case "select": {
      await guardFormInteraction(page, step.locator, options);
      await resolveLocator(page, step.locator).selectOption(step.value, { timeout: 10000 });
      return { message: `Selected "${step.value}" in ${describeLocator(step.locator)}` };
    }
    case "check": {
      await guardFormInteraction(page, step.locator, options);
      await resolveLocator(page, step.locator).check({ timeout: 10000 });
      return { message: `Checked ${describeLocator(step.locator)}` };
    }
    case "uncheck": {
      await guardFormInteraction(page, step.locator, options);
      await resolveLocator(page, step.locator).uncheck({ timeout: 10000 });
      return { message: `Unchecked ${describeLocator(step.locator)}` };
    }
    case "press": {
      await guardFormInteraction(page, step.locator, options);
      await resolveLocator(page, step.locator).press(step.key, { timeout: 10000 });
      return { message: `Pressed ${step.key} in ${describeLocator(step.locator)}` };
    }
    case "waitForTimeout": {
      await page.waitForTimeout(step.ms);
      return { message: `Waited ${step.ms}ms` };
    }
    case "assertUrl": {
      const current = page.url();
      if (!current.includes(step.contains)) {
        throw new Error(`Expected URL to contain "${step.contains}", got "${current}"`);
      }
      return { message: `URL contains "${step.contains}"` };
    }
    case "assertText": {
      const text = await resolveLocator(page, step.locator).innerText({ timeout: 10000 });
      if (!text.includes(step.contains)) {
        throw new Error(`Expected text "${step.contains}", got "${text.slice(0, 200)}"`);
      }
      return { message: `Text assertion passed` };
    }
    case "assertVisible": {
      await resolveLocator(page, step.locator).waitFor({ state: "visible", timeout: 10000 });
      return { message: `Element is visible` };
    }
    case "assertHidden": {
      await resolveLocator(page, step.locator).waitFor({ state: "hidden", timeout: 10000 });
      return { message: `Element is hidden` };
    }
    case "screenshot": {
      const name = sanitize(step.name ?? "screenshot");
      const file = path.join(screenshotDir, `${name}.png`);
      await page.screenshot({ path: file, fullPage: false });
      return { message: `Screenshot saved (${name}.png)`, screenshotPath: file };
    }
  }
}

function describeLocator(locator: LocatorDef): string {
  switch (locator.strategy) {
    case "role":
      return `role=${locator.role}${locator.name ? ` name="${locator.name}"` : ""}`;
    case "label":
      return `label="${locator.text}"`;
    case "text":
      return `text="${locator.text}"`;
    case "placeholder":
      return `placeholder="${locator.text}"`;
    case "testId":
      return `testId="${locator.testId}"`;
    case "css":
      return `css="${locator.selector}"`;
  }
}

function sanitize(name: string): string {
  return name.replace(/[^a-zA-Z0-9-_]+/g, "-").slice(0, 80) || "screenshot";
}

/** Run a persisted journey definition and capture evidence. */
export async function runJourney(options: RunJourneyOptions): Promise<JourneyRunResult> {
  const started = Date.now();
  const timeoutMs = options.timeoutMs ?? 120000;
  const logs: string[] = [];
  const stepResults: StepResult[] = [];
  const screenshots: { path: string; stepName: string }[] = [];
  const log = (line: string) => {
    logs.push(`[${new Date().toISOString()}] ${line}`);
  };

  const execDir = path.join(options.artifactDir, options.executionId);
  const screenshotDir = path.join(execDir, "screenshots");
  await fs.mkdir(screenshotDir, { recursive: true });

  let browser: Browser | undefined;
  let proxy: RunningSsrfProxy | undefined;
  let tracePath: string | null = null;
  let status: JourneyRunResult["status"] = "passed";
  let errorMessage: string | null = null;

  const deadline = Date.now() + timeoutMs;
  try {
    proxy = await startSsrfProxy({ allowPrivate: options.allowPrivate });
    browser = await chromium.launch({
      headless: true,
      executablePath: options.chromiumExecutablePath || process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
      args: [
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
      ],
    });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      proxy: { server: proxy.url, bypass: "<-loopback>" },
    });
    await installBrowserRequestGuard(context, { allowPrivate: options.allowPrivate });
    await context.tracing.start();
    const page = await context.newPage();
    page.on("console", (msg) => log(`console.${msg.type()}: ${msg.text()}`));
    page.on("pageerror", (error) => log(`pageerror: ${error.message}`));
    page.on("requestfailed", (req) => log(`requestfailed: ${req.url()} ${req.failure()?.errorText ?? ""}`));

    for (let i = 0; i < options.definition.steps.length; i++) {
      const step = options.definition.steps[i] as JourneyStep;
      if (Date.now() > deadline) {
        stepResults.push({
          index: i,
          action: step.action,
          status: "failed",
          message: `Journey timed out after ${timeoutMs}ms`,
          durationMs: 0,
        });
        status = "failed";
        errorMessage = `Journey timed out after ${timeoutMs}ms`;
        break;
      }
      const stepStarted = Date.now();
      try {
        const outcome = await executeStep(page, step, options, screenshotDir);
        stepResults.push({
          index: i,
          action: step.action,
          status: "passed",
          message: outcome.message,
          durationMs: Date.now() - stepStarted,
          ...(outcome.screenshotPath ? { screenshotPath: outcome.screenshotPath } : {}),
        });
        if (outcome.screenshotPath) {
          screenshots.push({ path: outcome.screenshotPath, stepName: `step-${i}` });
        }
        log(`step ${i} (${step.action}): passed — ${outcome.message}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : "step failed";
        // Capture failure evidence.
        const failureShot = path.join(screenshotDir, `failure-step-${i}.png`);
        await page.screenshot({ path: failureShot }).catch(() => undefined);
        screenshots.push({ path: failureShot, stepName: `failure-step-${i}` });
        stepResults.push({
          index: i,
          action: step.action,
          status: "failed",
          message,
          durationMs: Date.now() - stepStarted,
        });
        log(`step ${i} (${step.action}): FAILED — ${message}`);
        status = "failed";
        errorMessage = message;
        break;
      }
    }

    tracePath = path.join(execDir, "trace.zip");
    await context.tracing.stop({ path: tracePath });
    await context.close();
  } catch (error) {
    status = "error";
    errorMessage = error instanceof Error ? error.message : "journey runner error";
    log(`runner error: ${errorMessage}`);
  } finally {
    await browser?.close().catch(() => undefined);
    await proxy?.close().catch(() => undefined);
  }

  return {
    status,
    stepResults,
    logs,
    screenshots,
    tracePath,
    errorMessage,
    durationMs: Date.now() - started,
  };
}
