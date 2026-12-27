import type { BrowserContext } from "playwright";
import { chromiumResolverArgs, validateTarget } from "@flowcheck/check-engine";

export interface BrowserNetworkOptions {
  allowPrivate?: boolean;
}

/**
 * Validate every browser request at the routing layer. In particular, do not
 * continue file, data, blob, websocket, or other non-HTTP(S) scheme requests.
 * The initial declared targets are also pinned with Chromium resolver rules;
 * this guard covers page-initiated requests and redirects as defense in depth.
 */
export async function installBrowserRequestGuard(
  context: BrowserContext,
  options: BrowserNetworkOptions = {},
): Promise<void> {
  await context.route("**/*", async (route) => {
    const rawUrl = route.request().url();
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      await route.abort("blockedbyclient");
      return;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      await route.abort("blockedbyclient");
      return;
    }
    try {
      await validateTarget(rawUrl, { allowPrivate: options.allowPrivate });
      await route.continue();
    } catch {
      await route.abort("blockedbyclient");
    }
  });
}

/**
 * Build Chromium host-resolver rules for declared targets. A validated IP is
 * supplied instead of allowing Chromium to perform a second, unpinned DNS
 * lookup for that hostname. Literal IP targets need no resolver rule.
 */
export async function browserResolverArgs(
  targets: string[],
  options: BrowserNetworkOptions = {},
): Promise<string[]> {
  return chromiumResolverArgs(targets, options);
}
