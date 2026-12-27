import http from "node:http";
import net, { type LookupFunction, type Socket } from "node:net";
import { validateTarget, type ValidatedTarget } from "./ssrf.js";

export interface SsrfProxyOptions {
  /** Allow private targets only for an explicitly approved test network. */
  allowPrivate?: boolean;
  timeoutMs?: number;
}

export interface RunningSsrfProxy {
  /** Loopback-only HTTP proxy URL suitable for Chromium's proxy setting. */
  url: string;
  close: () => Promise<void>;
}

function pinnedLookup(addresses: string[]): LookupFunction {
  return (_hostname, options, callback) => {
    const family = options.family ?? 0;
    const candidates = addresses.filter((address) => {
      if (family === 4) return net.isIPv4(address);
      if (family === 6) return net.isIPv6(address);
      return true;
    });
    const list = candidates.length > 0 ? candidates : addresses;
    if (options.all) {
      callback(
        null,
        list.map((address) => ({ address, family: net.isIPv6(address) ? 6 : 4 })),
      );
      return;
    }
    const first = list[0];
    if (!first) {
      callback(new Error("No validated addresses available"), "", 0);
      return;
    }
    callback(null, first, net.isIPv6(first) ? 6 : 4);
  };
}

async function openPinnedSocket(addresses: string[], port: number): Promise<Socket> {
  let lastError: unknown;
  for (const address of addresses) {
    try {
      return await new Promise<Socket>((resolve, reject) => {
        const socket = net.connect({ host: address, port });
        socket.setTimeout(10_000, () => socket.destroy(new Error("Validated connection timed out")));
        // Keep an error observer attached until the caller installs its own
        // handlers, including errors immediately following a successful connect.
        socket.on("error", () => undefined);
        socket.once("error", reject);
        socket.once("connect", () => {
          socket.setTimeout(0);
          resolve(socket);
        });
      });
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Could not connect to a validated address");
}

function targetPort(target: ValidatedTarget, fallback: number): number {
  return target.url.port ? Number(target.url.port) : fallback;
}

/**
 * Start a loopback-only HTTP proxy used by managed Chromium processes.
 *
 * Plain HTTP requests are forwarded through a pinned Node HTTP transport.
 * HTTPS CONNECT requests are validated and opened directly to a validated IP;
 * TLS remains end-to-end between Chromium and the destination. Every new
 * request/tunnel is validated, so redirects and page-initiated requests cannot
 * reuse a one-time DNS decision.
 */
export async function startSsrfProxy(options: SsrfProxyOptions = {}): Promise<RunningSsrfProxy> {
  const timeoutMs = options.timeoutMs ?? 30_000;
  const sockets = new Set<Socket>();
  let closed = false;

  const track = (socket: Socket): void => {
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
  };

  const handleHttp = async (request: http.IncomingMessage, response: http.ServerResponse): Promise<void> => {
    let target: ValidatedTarget;
    try {
      const rawUrl = request.url ?? "";
      const absolute =
        rawUrl.startsWith("http://") || rawUrl.startsWith("https://")
          ? rawUrl
          : `http://${request.headers.host ?? ""}${rawUrl}`;
      target = await validateTarget(absolute, { allowPrivate: options.allowPrivate });
      if (target.url.protocol !== "http:") throw new Error("HTTPS requests must use CONNECT");
    } catch {
      response.writeHead(403, { "content-type": "text/plain" });
      response.end("Blocked by FlowCheck SSRF policy");
      return;
    }

    const headers: http.OutgoingHttpHeaders = { ...request.headers };
    delete headers["proxy-connection"];
    delete headers["proxy-authorization"];
    headers.connection = "close";
    headers.host = target.url.host;
    const upstream = http.request(
      {
        hostname: target.hostname,
        port: targetPort(target, 80),
        path: `${target.url.pathname}${target.url.search}`,
        method: request.method,
        headers,
        lookup: pinnedLookup(target.addresses),
        agent: false,
      },
      (upstreamResponse) => {
        response.writeHead(
          upstreamResponse.statusCode ?? 502,
          upstreamResponse.statusMessage,
          upstreamResponse.headers,
        );
        upstreamResponse.pipe(response);
      },
    );
    upstream.on("socket", track);
    upstream.setTimeout(timeoutMs, () => upstream.destroy(new Error("Upstream request timed out")));
    upstream.on("error", () => {
      if (!response.headersSent) {
        response.writeHead(502, { "content-type": "text/plain" });
        response.end("Upstream connection failed");
      } else {
        response.destroy();
      }
    });
    response.on("close", () => upstream.destroy());
    request.on("aborted", () => upstream.destroy());
    request.pipe(upstream);
  };

  const handleConnect = async (
    _request: http.IncomingMessage,
    client: Socket,
    head: Buffer,
  ): Promise<void> => {
    let target: ValidatedTarget;
    try {
      target = await validateTarget(`https://${_request.url}`, { allowPrivate: options.allowPrivate });
    } catch {
      client.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }

    let upstream: Socket;
    try {
      upstream = await openPinnedSocket(target.addresses, targetPort(target, 443));
      track(upstream);
    } catch {
      client.end("HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n");
      return;
    }

    client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    if (head.length > 0) upstream.write(head);
    client.pipe(upstream);
    upstream.pipe(client);
    client.on("error", () => upstream.destroy());
    upstream.on("error", () => client.destroy());
    client.on("close", () => upstream.destroy());
    upstream.on("close", () => client.destroy());
  };

  const server = http.createServer((request, response) => {
    void handleHttp(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(502);
      response.end();
    });
  });
  server.on("connection", track);
  server.on("connect", (request, client, head) => {
    const socket = client as Socket;
    track(socket);
    void handleConnect(request, socket, head).catch(() => socket.destroy());
  });
  server.on("clientError", (_error, socket) => socket.destroy());

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("SSRF proxy did not bind to a TCP port");
  }

  return {
    url: `http://127.0.0.1:${address.port}`,
    close: async () => {
      if (closed) return;
      closed = true;
      const stopping = new Promise<void>((resolve) => server.close(() => resolve()));
      for (const socket of sockets) socket.destroy();
      await stopping;
    },
  };
}
