/**
 * SSRF guard.
 *
 * Threat model: FlowCheck fetches arbitrary user-supplied URLs. Without
 * protection an attacker could make the server request cloud metadata
 * endpoints (169.254.169.254), internal services, or localhost admin
 * interfaces. Defenses implemented here:
 *
 *  1. URL scheme allowlist (http/https only), no embedded credentials.
 *  2. Hostname blocklist (localhost, *.localhost, metadata hostnames).
 *  3. DNS resolution of ALL A/AAAA records; every resolved IP must be a
 *     public, globally routable address (unless explicitly allowed).
 *  4. DNS pinning: the HTTP(S) request is connected to the *validated* IP
 *     addresses only (custom `lookup`), defeating DNS-rebinding TOCTOU
 *     between validation and connection. TLS SNI/cert validation still
 *     uses the original hostname.
 *  5. Every redirect target is re-validated through the same pipeline.
 *
 * Known limitation (documented in docs/SECURITY.md): browser-based checks
 * run in an isolated worker container with restricted networking; the
 * Playwright engine pre-validates journey URLs with this module and
 * intercepts requests, but cannot pin IPs the way safeFetch does.
 */
import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net, { type LookupFunction } from "node:net";
import {
  CheckTimeoutError,
  SsrfBlockedError,
  type SafeFetchOptions,
  type SafeFetchResponse,
} from "./types.js";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata.google",
  "instance-data",
]);

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (host.endsWith(".localhost")) return true;
  if (host.endsWith(".local")) return true;
  if (host.endsWith(".internal")) return true;
  return false;
}

/** Parse an IPv4 address into 4 octets, or null. */
function parseIpv4(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    octets.push(n);
  }
  return octets;
}

/** True if the IPv4 address is NOT a public, globally routable address. */
export function isNonPublicIpv4(ip: string): boolean {
  const o = parseIpv4(ip);
  if (!o) return true;
  const [a, b] = o as [number, number, number, number];
  if (a === 0) return true; // 0.0.0.0/8 "this host"
  if (a === 10) return true; // private
  if (a === 127) return true; // loopback
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 192 && b === 168) return true; // private
  if (a === 169 && b === 254) return true; // link-local (incl. cloud metadata)
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT shared space
  if (a === 192 && b === 0) return true; // IETF protocol assignments / TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51) return true; // TEST-NET-2
  if (a === 203 && b === 0) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast + reserved
  if (a === 240) return true; // reserved (covered by >=224, kept for clarity)
  return false;
}

/** Expand an IPv6 address into eight validated 16-bit groups. */
function parseIpv6Groups(ip: string): number[] | null {
  let addr = ip.toLowerCase().split("%", 1)[0] ?? "";
  if (!addr) return null;
  const hasEmbeddedIpv4 = addr.includes(".");

  // An embedded IPv4 address occupies the final two groups. Convert it before
  // expanding `::`, so mapped and compatible forms cannot bypass classification.
  if (hasEmbeddedIpv4) {
    const colon = addr.lastIndexOf(":");
    if (colon < 0) return null;
    const octets = parseIpv4(addr.slice(colon + 1));
    if (!octets) return null;
    const [a, b, c, d] = octets as [number, number, number, number];
    addr = `${addr.slice(0, colon + 1)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }

  const halves = addr.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  if (halves.length === 1 && left.length !== 8) return null;
  const missing = 8 - left.length - right.length;
  if (missing < 0 || (halves.length === 1 && missing !== 0)) return null;
  const parts = [...left, ...Array.from({ length: missing }, () => "0"), ...right];
  if (parts.length !== 8 || parts.some((part) => !/^[0-9a-f]{1,4}$/.test(part))) return null;
  return parts.map((part) => Number.parseInt(part, 16));
}

function inIpv6Prefix(groups: number[], prefix: string, length: number): boolean {
  const prefixGroups = parseIpv6Groups(prefix);
  if (!prefixGroups) return false;
  for (let index = 0; index < 8; index++) {
    const remaining = length - index * 16;
    if (remaining <= 0) return true;
    const mask = remaining >= 16 ? 0xffff : (0xffff << (16 - remaining)) & 0xffff;
    if (((groups[index] ?? 0) & mask) !== ((prefixGroups[index] ?? 0) & mask)) return false;
  }
  return true;
}

function ipv4FromGroups(groups: number[], high: number, low: number): string {
  return `${(groups[high] ?? 0) >> 8}.${(groups[high] ?? 0) & 0xff}.${(groups[low] ?? 0) >> 8}.${(groups[low] ?? 0) & 0xff}`;
}

/** True if the IPv6 address is NOT a public, globally routable address. */
export function isNonPublicIpv6(ip: string): boolean {
  const groups = parseIpv6Groups(ip);
  if (!groups) return true;
  const [g0 = 0] = groups;

  // IPv4-mapped addresses inherit the embedded IPv4 classification. Other
  // IPv4-compatible and transition mechanisms are blocked conservatively.
  if (groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff) {
    return isNonPublicIpv4(ipv4FromGroups(groups, 6, 7));
  }
  // Do not attempt to interpret less common embedded-IPv4 transition forms.
  if (ip.includes(".")) return true;
  if (groups.slice(0, 6).every((group) => group === 0)) return true; // ::/96, including compatible
  if (
    inIpv6Prefix(groups, "64:ff9b::", 96) || // NAT64 well-known prefix
    inIpv6Prefix(groups, "64:ff9b:1::", 48) || // NAT64 local-use prefix
    inIpv6Prefix(groups, "2001::", 32) || // Teredo
    inIpv6Prefix(groups, "2002::", 16) || // 6to4
    inIpv6Prefix(groups, "2001:2::", 48) || // benchmarking
    inIpv6Prefix(groups, "2001:10::", 28) || // ORCHID
    inIpv6Prefix(groups, "2001:20::", 28) || // ORCHIDv2
    inIpv6Prefix(groups, "2001::", 23) || // IETF protocol assignments
    inIpv6Prefix(groups, "2001:db8::", 32) || // documentation
    inIpv6Prefix(groups, "3fff::", 20) || // documentation
    inIpv6Prefix(groups, "5f00::", 16) || // segment routing
    inIpv6Prefix(groups, "100::", 64) // discard-only
  ) {
    return true;
  }
  if ((g0 & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((g0 & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g0 & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local (deprecated)
  if ((g0 & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  return false;
}

/** True if the IP (v4 or v6) is not publicly routable. */
export function isNonPublicIp(ip: string): boolean {
  if (net.isIPv4(ip)) return isNonPublicIpv4(ip);
  if (net.isIPv6(ip)) return isNonPublicIpv6(ip);
  return true; // unparseable → treat as blocked
}

export interface ValidatedTarget {
  url: URL;
  hostname: string;
  addresses: string[];
}

/**
 * Validate a target URL and resolve its host to IP addresses, ensuring
 * every address is public (unless allowPrivate). Returns the validated
 * addresses for DNS pinning.
 */
export async function validateTarget(
  rawUrl: string,
  options: { allowPrivate?: boolean } = {},
): Promise<ValidatedTarget> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new SsrfBlockedError(`Invalid URL: ${rawUrl}`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SsrfBlockedError(`Blocked URL scheme: ${url.protocol}`);
  }
  if (url.username || url.password) {
    throw new SsrfBlockedError("URLs with embedded credentials are not allowed");
  }
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!hostname) throw new SsrfBlockedError("URL must include a hostname");
  if (isBlockedHostname(hostname)) {
    throw new SsrfBlockedError(`Blocked hostname: ${hostname}`);
  }

  // Literal IP in URL: classify directly, no DNS needed.
  if (net.isIP(hostname)) {
    if (!options.allowPrivate && isNonPublicIp(hostname)) {
      throw new SsrfBlockedError(`Blocked non-public IP target: ${hostname}`);
    }
    return { url, hostname, addresses: [hostname] };
  }

  let records: { address: string; family: number }[];
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new SsrfBlockedError(`DNS resolution failed for host: ${hostname}`);
  }
  if (records.length === 0) {
    throw new SsrfBlockedError(`DNS resolution returned no addresses for host: ${hostname}`);
  }
  if (!options.allowPrivate) {
    for (const record of records) {
      if (isNonPublicIp(record.address)) {
        throw new SsrfBlockedError(`Host ${hostname} resolves to a non-public address (${record.address})`);
      }
    }
  }
  return { url, hostname, addresses: records.map((r) => r.address) };
}

/** Build Chromium resolver rules pinned to previously validated addresses. */
export async function chromiumResolverArgs(
  targets: string[],
  options: { allowPrivate?: boolean } = {},
): Promise<string[]> {
  const rules = new Map<string, string>();
  for (const target of targets) {
    const validated = await validateTarget(target, { allowPrivate: options.allowPrivate });
    if (net.isIP(validated.hostname) !== 0) continue;
    const address = validated.addresses[0];
    if (address) rules.set(validated.hostname, address);
  }
  if (rules.size === 0) return [];
  const rule = [...rules].map(([hostname, address]) => `MAP ${hostname} ${address}`).join(",");
  return [`--host-resolver-rules=${rule}`];
}

interface RawResponse {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: string;
}

/** Single HTTP(S) request pinned to validated IP addresses. */
function pinnedRequest(
  target: ValidatedTarget,
  options: Required<Pick<SafeFetchOptions, "timeoutMs">> & SafeFetchOptions,
): Promise<RawResponse> {
  const { url, hostname, addresses } = target;
  const isHttps = url.protocol === "https:";
  const port = url.port ? Number(url.port) : isHttps ? 443 : 80;

  return new Promise<RawResponse>((resolve, reject) => {
    const lookup: LookupFunction = (_host, lookupOptions, callback) => {
      // Pin to validated addresses only — never re-resolve.
      const family = lookupOptions?.family ?? 0;
      const candidates = addresses.filter((a) => {
        if (family === 4) return net.isIPv4(a);
        if (family === 6) return net.isIPv6(a);
        return true;
      });
      const list = candidates.length > 0 ? candidates : addresses;
      if (lookupOptions?.all) {
        callback(
          null,
          list.map((address) => ({
            address,
            family: net.isIPv6(address) ? 6 : 4,
          })),
        );
      } else {
        const first = list[0] as string;
        callback(null, first, net.isIPv6(first) ? 6 : 4);
      }
    };

    const requestOptions: http.RequestOptions & { servername?: string } = {
      hostname,
      port,
      path: `${url.pathname}${url.search}`,
      method: options.method ?? "GET",
      headers: {
        ...(options.headers ?? {}),
        Host: url.host,
        "User-Agent":
          options.userAgent ??
          options.headers?.["User-Agent"] ??
          options.headers?.["user-agent"] ??
          "FlowCheck/0.1 (+https://github.com/sceneio-studio/flowcheck)",
        Accept: options.headers?.Accept ?? options.headers?.accept ?? "*/*",
      },
      lookup,
      timeout: options.timeoutMs,
    };
    if (isHttps) {
      // SNI + certificate validation against the original hostname.
      requestOptions.servername = hostname;
    }

    const transport = isHttps ? https : http;
    const req = transport.request(requestOptions, (res) => {
      const chunks: Buffer[] = [];
      let size = 0;
      const MAX_BODY = 5 * 1024 * 1024; // 5 MB cap — resource exhaustion guard
      res.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BODY) {
          req.destroy(new Error("Response body exceeded 5 MB limit"));
          return;
        }
        chunks.push(chunk);
      });
      res.on("end", () => {
        const headers: Record<string, string> = {};
        for (const [key, value] of Object.entries(res.headers)) {
          headers[key] = Array.isArray(value) ? value.join(", ") : (value ?? "");
        }
        resolve({
          status: res.statusCode ?? 0,
          statusText: res.statusMessage ?? "",
          headers,
          body: Buffer.concat(chunks).toString("utf8"),
        });
      });
    });
    req.on("timeout", () => {
      req.destroy(new CheckTimeoutError(`Request timed out after ${options.timeoutMs}ms`));
    });
    req.on("error", reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

const SENSITIVE_REDIRECT_HEADERS = new Set([
  "authorization",
  "proxy-authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  "x-auth-token",
  "x-flowcheck-signature",
]);

function withoutHeaders(
  headers: Record<string, string> | undefined,
  names: Set<string>,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers ?? {})) {
    if (!names.has(name.toLowerCase())) result[name] = value;
  }
  return result;
}

/**
 * Fetch a URL with full SSRF protection: validate → resolve → pin → follow
 * redirects with re-validation at every hop.
 */
export async function safeFetch(rawUrl: string, options: SafeFetchOptions = {}): Promise<SafeFetchResponse> {
  const timeoutMs = options.timeoutMs ?? 10000;
  const maxRedirects = options.maxRedirects ?? 5;
  const redirectChain: string[] = [];
  let current = rawUrl;
  let method = options.method ?? "GET";
  let headers = options.headers;
  let body = options.body;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const target = await validateTarget(current, { allowPrivate: options.allowPrivate });
    const started = Date.now();
    const res = await pinnedRequest(target, { ...options, method, headers, body, timeoutMs });
    const durationMs = Date.now() - started;

    if ([301, 302, 303, 307, 308].includes(res.status) && res.headers["location"]) {
      // maxRedirects=0 means "do not follow": return the redirect itself so
      // HTTP checks can report its status and Location header. A positive
      // limit that is exhausted is still an error.
      if (maxRedirects === 0) {
        return {
          status: res.status,
          statusText: res.statusText,
          headers: res.headers,
          body: res.body,
          finalUrl: current,
          redirectChain: redirectChain,
          durationMs,
        };
      }
      if (hop === maxRedirects) {
        throw new SsrfBlockedError(`Too many redirects (>${maxRedirects})`);
      }
      const nextUrl = new URL(res.headers["location"], current);
      const previousUrl = new URL(current);
      redirectChain.push(current);
      // Browser-compatible redirect semantics: do not replay a POST body or
      // credentials to a different origin. Every hop is validated again above.
      if (
        (res.status === 303 && method !== "HEAD") ||
        ([301, 302].includes(res.status) && method === "POST")
      ) {
        method = "GET";
        body = undefined;
        headers = withoutHeaders(headers, new Set(["content-length", "content-type", "transfer-encoding"]));
      }
      if (nextUrl.origin !== previousUrl.origin) {
        headers = withoutHeaders(headers, SENSITIVE_REDIRECT_HEADERS);
      }
      current = nextUrl.toString();
      continue;
    }
    return {
      status: res.status,
      statusText: res.statusText,
      headers: res.headers,
      body: res.body,
      finalUrl: current,
      redirectChain,
      durationMs,
    };
  }
  throw new SsrfBlockedError(`Too many redirects (>${maxRedirects})`);
}
