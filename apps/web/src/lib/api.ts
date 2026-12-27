export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function csrfToken(): string {
  const cookie = document.cookie.split("; ").find((part) => part.startsWith("flowcheck_csrf="));
  if (cookie) return decodeURIComponent(cookie.slice("flowcheck_csrf=".length));
  return localStorage.getItem("flowcheck_csrf") ?? "";
}

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const method = options.method?.toUpperCase() ?? "GET";
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (!["GET", "HEAD", "OPTIONS"].includes(method) && csrfToken()) headers.set("x-csrf-token", csrfToken());
  const response = await fetch(path, { ...options, method, headers, credentials: "include" });
  const contentType = response.headers.get("content-type") ?? "";
  const data = contentType.includes("application/json") ? await response.json() : await response.text();
  if (!response.ok) {
    const body = typeof data === "object" && data !== null ? (data as any).error : undefined;
    throw new ApiError(body?.message ?? `Request failed (${response.status})`, response.status, body?.code);
  }
  return data as T;
}

export function jsonBody(value: unknown): BodyInit {
  return JSON.stringify(value);
}

export function rememberCsrf(token: string) {
  localStorage.setItem("flowcheck_csrf", token);
}
