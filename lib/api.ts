/** Base URL of the Express API (see .env.example). */
export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000/api/v1"
).replace(/\/$/, "");

export type SessionKind = "admin" | "member";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public fields?: { path: string; message: string }[],
  ) {
    super(message);
  }
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  meta?: { pagination?: Pagination; [key: string]: unknown };
  error?: { code?: string; message?: string; fields?: { path: string; message: string }[] };
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const REFRESH_PATH: Record<SessionKind, string> = {
  admin: "/auth/refresh",
  member: "/member-auth/refresh",
};

// One refresh at a time per session kind, shared by parallel requests.
const refreshing: Partial<Record<SessionKind, Promise<boolean>>> = {};

export function refreshSession(kind: SessionKind): Promise<boolean> {
  refreshing[kind] ??= fetch(`${API_URL}${REFRESH_PATH[kind]}`, { method: "POST", credentials: "include" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      delete refreshing[kind];
    });
  return refreshing[kind];
}

async function parse<T>(res: Response): Promise<{ data: T; pagination?: Pagination; meta?: Record<string, unknown> }> {
  const body = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || !body?.success) {
    throw new ApiError(
      res.status,
      body?.error?.message ?? (res.status >= 500 ? "Server error. Please try again." : "Request failed"),
      body?.error?.code,
      body?.error?.fields,
    );
  }
  return { data: body.data as T, pagination: body.meta?.pagination, meta: body.meta };
}

/**
 * Browser-side API call with cookies. On a 401 it refreshes the session once
 * and retries, so short-lived access tokens are invisible to the user.
 */
export async function apiRequest<T>(
  path: string,
  init: RequestInit & { session?: SessionKind; json?: unknown } = {},
): Promise<{ data: T; pagination?: Pagination; meta?: Record<string, unknown> }> {
  const { session = "admin", json, headers, ...rest } = init;
  const doFetch = () =>
    fetch(`${API_URL}${path}`, {
      credentials: "include",
      ...rest,
      headers: json !== undefined ? { "Content-Type": "application/json", ...headers } : headers,
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });

  let res: Response;
  try {
    res = await doFetch();
    if (res.status === 401 && (await refreshSession(session))) res = await doFetch();
  } catch {
    throw new ApiError(0, "Can't reach the server. Is the API running?");
  }
  return parse<T>(res);
}

export async function api<T>(path: string, init?: Parameters<typeof apiRequest>[1]): Promise<T> {
  return (await apiRequest<T>(path, init)).data;
}

/**
 * Multipart upload with progress (fetch has no upload progress, so XHR is used).
 * Refreshes the admin session first so a long upload doesn't fail with 401.
 */
export async function uploadWithProgress<T>(
  path: string,
  method: "POST" | "PUT",
  form: FormData,
  onProgress: (percent: number) => void,
): Promise<T> {
  await apiRequest("/auth/me").catch(() => undefined); // refreshes cookies if needed

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, `${API_URL}${path}`);
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let body: Envelope<T> | null = null;
      try {
        body = JSON.parse(xhr.responseText) as Envelope<T>;
      } catch {
        body = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && body?.success) resolve(body.data as T);
      else
        reject(
          new ApiError(xhr.status, body?.error?.message ?? "Upload failed", body?.error?.code, body?.error?.fields),
        );
    };
    xhr.onerror = () => reject(new ApiError(0, "Upload failed: can't reach the server"));
    xhr.send(form);
  });
}

/** First field message for a given field path, if the API returned one. */
export function fieldError(err: unknown, path: string): string | undefined {
  return err instanceof ApiError ? err.fields?.find((f) => f.path === path)?.message : undefined;
}
