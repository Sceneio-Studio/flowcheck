import { seoCheckConfigSchema } from "@flowcheck/shared";
import { safeFetch } from "./ssrf.js";
import type { CheckResult } from "./types.js";

export interface SeoCheckInput {
  url: string;
  config?: Record<string, unknown>;
  allowPrivate?: boolean;
}

function metaContent(html: string, pattern: RegExp): string | null {
  const match = html.match(pattern);
  return match?.[1]?.trim() || null;
}

/**
 * Basic on-page SEO signals only (title, meta description, canonical,
 * heading structure, image alt text, robots directives). This is NOT a
 * complete SEO audit — results state exactly what was measured.
 */
export async function runSeoCheck(input: SeoCheckInput): Promise<CheckResult> {
  const started = Date.now();
  const config = seoCheckConfigSchema.parse(input.config ?? {});
  let res;
  try {
    res = await safeFetch(input.url, {
      timeoutMs: config.timeoutMs,
      allowPrivate: input.allowPrivate,
    });
  } catch (error) {
    return {
      checkName: "seo",
      status: "failed",
      message: error instanceof Error ? error.message : "SEO check failed",
      details: {},
      durationMs: Date.now() - started,
    };
  }
  if (res.status >= 400) {
    return {
      checkName: "seo",
      status: "failed",
      message: `Page returned HTTP ${res.status}`,
      details: { status: res.status },
      durationMs: Date.now() - started,
    };
  }

  const html = res.body;
  const title = metaContent(html, /<title[^>]*>([^<]*)<\/title>/i);
  const metaDescription = metaContent(
    html,
    /<meta[^>]*name\s*=\s*["']description["'][^>]*content\s*=\s*["']([^"']*)["']/i,
  );
  const canonical = metaContent(
    html,
    /<link[^>]*rel\s*=\s*["']canonical["'][^>]*href\s*=\s*["']([^"']*)["']/i,
  );
  const robots = metaContent(html, /<meta[^>]*name\s*=\s*["']robots["'][^>]*content\s*=\s*["']([^"']*)["']/i);
  const headings = {
    h1: (html.match(/<h1[\s>]/gi) ?? []).length,
    h2: (html.match(/<h2[\s>]/gi) ?? []).length,
    h3: (html.match(/<h3[\s>]/gi) ?? []).length,
  };
  const images = [...html.matchAll(/<img\s[^>]*>/gi)].map((m) => m[0] as string);
  const imagesMissingAlt = images.filter((tag) => !/\salt\s*=/i.test(tag)).length;

  const issues: string[] = [];
  if (!title) issues.push("Missing page title");
  if (!metaDescription) issues.push("Missing meta description");
  if (!canonical) issues.push("Missing canonical URL");
  if (headings.h1 === 0) issues.push("No h1 heading found");
  if (headings.h1 > 1) issues.push(`Multiple h1 headings (${headings.h1})`);
  if (imagesMissingAlt > 0) issues.push(`${imagesMissingAlt} image(s) missing alt text`);

  return {
    checkName: "seo",
    status: issues.length === 0 ? "passed" : "warning",
    message: issues.length === 0 ? "Basic SEO signals look good" : issues.join("; "),
    details: {
      title,
      metaDescription,
      canonical,
      robots,
      headings,
      imageCount: images.length,
      imagesMissingAlt,
      issues,
      note: "Basic on-page signals only — not a complete SEO audit.",
    },
    durationMs: Date.now() - started,
  };
}
