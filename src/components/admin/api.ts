export class ApiError extends Error {
  constructor(message: string, public status: number, public fields?: { path: string; message: string }[]) { super(message); }
}
/** Small fetch wrapper for the admin API. Redirects to the login page when the session has expired. */
export async function api<T = unknown>(url: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`; }
  if (!r.ok) throw new ApiError(j.error ?? "Request failed", r.status, j.fields);
  return j as T;
}
