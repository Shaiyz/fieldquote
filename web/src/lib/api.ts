/** Browser calls go to /api/app/<path>, which forwards to {BACKEND_API_URL}/api/v1/<path> with the session cookie. */
export type Result<T> = { ok: true; data: T } | { ok: false; code: string; status: number };

async function wrap<T>(p: Promise<Response>): Promise<Result<T>> {
  try {
    const res = await p;
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data: data as T };
    return { ok: false, code: typeof data?.error === "string" ? data.error : String(res.status), status: res.status };
  } catch {
    return { ok: false, code: "network", status: 0 };
  }
}

export const get = <T,>(path: string) => wrap<T>(fetch(`/api/app/${path}`, { cache: "no-store" }));

export const post = <T,>(path: string, body: unknown = {}) =>
  wrap<T>(fetch(`/api/app/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));

export const upload = <T,>(path: string, form: FormData) => wrap<T>(fetch(`/api/app/${path}`, { method: "POST", body: form }));

/** A file the backend serves (PDF, receipt), opened through the proxy. */
export const fileUrl = (path: string) => `/api/app/${path}`;
