import { linkCheckConfigSchema } from "@flowcheck/shared";
import { safeFetch } from "./ssrf.js";
import type { CheckResult } from "./types.js";

export interface LinkCheckInput {
  url: string;
  config?: Record<string, unknown>;
  allowPrivate?: boolean;
}

interface BrokenLink {
  from: string;
  href: string;
  status: number | null;
  error: string | null;
}

/** Extract href targets from HTML. Regex-based by design (no DOM dependency). */
export function extractLinks(html: string): string[] {
  const hrefs: string[] = [];
  const pattern = /<a\s[^>]*href\s*=\s*["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) !== null) {
    const href = match[1]?.trim();
    if (
      href &&
      !href.startsWith("#") &&
      !href.startsWith("mailto:") &&
      !href.startsWith("tel:") &&
      !href.startsWith("javascript:")
    ) {
      hrefs.push(href);
    }
  }
  return hrefs;
}

/**
 * Bounded same-origin crawler. Discovers links, checks each unique URL once,
 * reports broken links. External links are only checked when configured.
 */
export async function runLinkCheck(input: LinkCheckInput): Promise<CheckResult> {
  const started = Date.now();
  const config = linkCheckConfigSchema.parse(input.config ?? {});
  const seed = new URL(input.url);
  const origin = seed.origin;

  const visited = new Set<string>();
  const queue: { url: string; depth: number }[] = [{ url: seed.toString(), depth: 0 }];
  const broken: BrokenLink[] = [];
  let checked = 0;
  let pagesCrawled = 0;

  while (queue.length > 0 && checked < config.maxPages) {
    const item = queue.shift() as { url: string; depth: number };
    const normalized = normalize(item.url);
    if (!normalized || visited.has(normalized)) continue;
    visited.add(normalized);
    checked++;

    let res;
    try {
      res = await safeFetch(normalized, {
        timeoutMs: config.timeoutMs,
        maxRedirects: 3,
        allowPrivate: input.allowPrivate,
      });
    } catch (error) {
      broken.push({
        from: item.url,
        href: normalized,
        status: null,
        error: error instanceof Error ? error.message : "fetch failed",
      });
      continue;
    }
    if (res.status >= 400) {
      broken.push({ from: item.url, href: normalized, status: res.status, error: null });
      continue;
    }
    const contentType = res.headers["content-type"] ?? "";
    if (!contentType.includes("text/html") || item.depth >= config.maxDepth) continue;
    pagesCrawled++;
    for (const href of extractLinks(res.body)) {
      let absolute: URL;
      try {
        absolute = new URL(href, res.finalUrl);
      } catch {
        continue;
      }
      if (absolute.protocol !== "http:" && absolute.protocol !== "https:") continue;
      const sameOrigin = absolute.origin === origin;
      if (!sameOrigin && !config.includeExternal) continue;
      const target = normalize(absolute.toString());
      if (target && !visited.has(target)) {
        queue.push({ url: target, depth: item.depth + 1 });
      }
    }
  }

  return {
    checkName: "links",
    status: broken.length === 0 ? "passed" : "failed",
    message:
      broken.length === 0
        ? `Checked ${checked} links across ${pagesCrawled} pages — no broken links`
        : `${broken.length} broken link(s) found out of ${checked} checked`,
    details: {
      checked,
      pagesCrawled,
      brokenLinks: broken.slice(0, 100),
      truncated: broken.length > 100,
    },
    durationMs: Date.now() - started,
  };
}

function normalize(raw: string): string | null {
  try {
    const url = new URL(raw);
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}
