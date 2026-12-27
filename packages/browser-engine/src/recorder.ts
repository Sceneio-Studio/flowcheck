/**
 * Visual recorder session.
 *
 * A recorder session owns a real Chromium page. The web UI displays a live
 * screenshot; the user clicks on the screenshot to interact. Clicks are
 * mapped back to page coordinates, the element under the point is resolved
 * to an accessible locator (role/label/text/test-id preferred, CSS as
 * fallback), and a journey step is recorded. Steps can be edited, deleted
 * and saved as a persisted journey definition.
 *
 * This is a real browser session — not an animation or static mock.
 */
import { chromium, type Browser, type Page } from "playwright";
import { startSsrfProxy, validateTarget, type RunningSsrfProxy } from "@flowcheck/check-engine";
import type { JourneyDefinition, JourneyStep, Locator } from "@flowcheck/shared";
import { installBrowserRequestGuard } from "./network.js";

export interface RecorderState {
  sessionId: string;
  url: string;
  title: string;
  screenshotBase64: string;
  viewport: { width: number; height: number };
  steps: JourneyStep[];
}

interface ElementInfo {
  tag: string;
  text: string;
  role: string | null;
  ariaLabel: string | null;
  placeholder: string | null;
  testId: string | null;
  id: string | null;
  className: string | null;
  type: string | null;
  href: string | null;
  insideForm: boolean;
}

export class RecorderSession {
  readonly sessionId: string;
  private browser: Browser | undefined;
  private proxy: RunningSsrfProxy | undefined;
  private page: Page | undefined;
  private steps: JourneyStep[] = [];
  private url = "";
  private allowFormSubmission = false;

  constructor(sessionId: string) {
    this.sessionId = sessionId;
  }

  async start(
    url: string,
    allowPrivate?: boolean,
    allowFormSubmission = false,
    chromiumExecutablePath?: string,
  ): Promise<RecorderState> {
    this.allowFormSubmission = allowFormSubmission;
    try {
      await validateTarget(url, { allowPrivate });
      this.proxy = await startSsrfProxy({ allowPrivate });
      this.browser = await chromium.launch({
        headless: true,
        executablePath: chromiumExecutablePath || undefined,
        args: [
          "--no-sandbox",
          "--disable-dev-shm-usage",
          "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
        ],
      });
      const context = await this.browser.newContext({
        viewport: { width: 1280, height: 800 },
        proxy: { server: this.proxy.url, bypass: "<-loopback>" },
      });
      await installBrowserRequestGuard(context, { allowPrivate });
      this.page = await context.newPage();
      await this.page.goto(url, { waitUntil: "domcontentloaded" });
      this.url = this.page.url();
      this.steps = [{ action: "goto", url: this.url }];
      return await this.snapshot();
    } catch (error) {
      await this.stop();
      throw error;
    }
  }

  async snapshot(): Promise<RecorderState> {
    if (!this.page) throw new Error("Recorder session is not started");
    const screenshot = await this.page.screenshot({ type: "png" });
    return {
      sessionId: this.sessionId,
      url: this.page.url(),
      title: await this.page.title().catch(() => ""),
      screenshotBase64: screenshot.toString("base64"),
      viewport: { width: 1280, height: 800 },
      steps: [...this.steps],
    };
  }

  /** Click at screenshot coordinates (CSS pixels in the 1280x800 viewport). */
  async clickAt(x: number, y: number): Promise<RecorderState> {
    if (!this.page) throw new Error("Recorder session is not started");
    const info = await this.page.evaluate(
      ([px, py]) => {
        const el = document.elementFromPoint(px, py) as HTMLElement | null;
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        return {
          tag: el.tagName.toLowerCase(),
          text: (el.innerText ?? "").trim().slice(0, 120),
          role: el.getAttribute("role"),
          ariaLabel: el.getAttribute("aria-label"),
          placeholder: el.getAttribute("placeholder"),
          testId: el.getAttribute("data-testid"),
          id: el.id || null,
          className: typeof el.className === "string" ? el.className.slice(0, 120) : null,
          type: el.getAttribute("type"),
          href: el instanceof HTMLAnchorElement ? el.href : null,
          insideForm: Boolean(el.closest("form")),
          rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        };
      },
      [x, y] as const,
    );
    if (!info) throw new Error("No element at click point");
    if (info.insideForm && !this.allowFormSubmission) {
      throw new Error("Form interaction blocked: use an explicitly approved test environment");
    }
    const locator = locatorForElement(info as ElementInfo & { rect: unknown });
    this.steps.push({ action: "click", locator });
    await this.page.mouse.click(x, y);
    await this.page.waitForTimeout(300);
    return this.snapshot();
  }

  async fillAt(x: number, y: number, value: string): Promise<RecorderState> {
    if (!this.page) throw new Error("Recorder session is not started");
    const info = await this.page.evaluate(
      ([px, py]) => {
        const el = document.elementFromPoint(px, py) as HTMLElement | null;
        if (!el) return null;
        return {
          tag: el.tagName.toLowerCase(),
          text: (el.innerText ?? "").trim().slice(0, 120),
          role: el.getAttribute("role"),
          ariaLabel: el.getAttribute("aria-label"),
          placeholder: el.getAttribute("placeholder"),
          testId: el.getAttribute("data-testid"),
          id: el.id || null,
          className: typeof el.className === "string" ? el.className.slice(0, 120) : null,
          type: el.getAttribute("type"),
          href: null,
          insideForm: Boolean(el.closest("form")),
        };
      },
      [x, y] as const,
    );
    if (!info) throw new Error("No element at click point");
    if (info.insideForm && !this.allowFormSubmission) {
      throw new Error("Form interaction blocked: use an explicitly approved test environment");
    }
    const locator = locatorForElement(info as ElementInfo);
    this.steps.push({ action: "fill", locator, value });
    await this.page.mouse.click(x, y);
    await this.page.keyboard.type(value);
    return this.snapshot();
  }

  async addStep(step: JourneyStep): Promise<RecorderState> {
    this.steps.push(step);
    return this.snapshot();
  }

  async updateStep(index: number, step: JourneyStep): Promise<RecorderState> {
    if (index < 0 || index >= this.steps.length) throw new Error("Step index out of range");
    this.steps[index] = step;
    return this.snapshot();
  }

  async deleteStep(index: number): Promise<RecorderState> {
    if (index < 0 || index >= this.steps.length) throw new Error("Step index out of range");
    this.steps.splice(index, 1);
    return this.snapshot();
  }

  definition(): JourneyDefinition {
    return { version: 1, steps: [...this.steps] };
  }

  async stop(): Promise<void> {
    await this.browser?.close().catch(() => undefined);
    await this.proxy?.close().catch(() => undefined);
    this.browser = undefined;
    this.proxy = undefined;
    this.page = undefined;
  }
}

function locatorForElement(info: ElementInfo): Locator {
  if (info.testId) return { strategy: "testId", testId: info.testId };
  if (info.ariaLabel) return { strategy: "label", text: info.ariaLabel };
  if (info.placeholder) return { strategy: "placeholder", text: info.placeholder };
  const role = info.role ?? implicitRole(info.tag, info.type);
  if (role && info.text) return { strategy: "role", role, name: info.text };
  if (info.text && (info.tag === "a" || info.tag === "button")) {
    return { strategy: "text", text: info.text };
  }
  if (info.id) return { strategy: "css", selector: `#${cssEscape(info.id)}` };
  return { strategy: "css", selector: info.tag };
}

function implicitRole(tag: string, type: string | null): string | null {
  if (tag === "button") return "button";
  if (tag === "a") return "link";
  if (tag === "input") {
    if (type === "checkbox" || type === "radio") return "checkbox";
    if (type === "submit" || type === "button") return "button";
    return "textbox";
  }
  if (tag === "select") return "combobox";
  if (tag === "textarea") return "textbox";
  return null;
}

function cssEscape(value: string): string {
  return value.replace(/[^a-zA-Z0-9-_]/g, (c) => `\\${c}`);
}
