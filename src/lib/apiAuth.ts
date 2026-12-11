import "server-only";
import { NextResponse } from "next/server";
import { Prisma, type Role } from "@prisma/client";
import { ZodError } from "zod";
import { getAdmin } from "./auth";

export const fail = (error: string, status = 400, extra: Record<string, unknown> = {}) => NextResponse.json({ error, ...extra }, { status });

type Guard = { user: NonNullable<Awaited<ReturnType<typeof getAdmin>>>; res?: never } | { res: NextResponse; user?: never };

/** Authenticates an admin API request: session cookie, same-origin check for writes, optional role check. */
export async function guard(req: Request, roles?: Role[]): Promise<Guard> {
  if (!["GET", "HEAD"].includes(req.method)) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (origin) {
      let ok = false;
      try { ok = new URL(origin).host === host; } catch { /* malformed origin */ }
      if (!ok) return { res: fail("Cross-origin request blocked.", 403) };
    }
  }
  const user = await getAdmin();
  if (!user) return { res: fail("Not signed in.", 401) };
  if (roles && !roles.includes(user.role)) return { res: fail("You don't have permission to do that.", 403) };
  return { user };
}

/** Wraps a handler so validation, conflict and unexpected errors become clean JSON responses. */
export async function safely(fn: () => Promise<NextResponse>) {
  try { return await fn(); }
  catch (e) {
    if (e instanceof ZodError) return fail(e.issues[0]?.message ?? "Invalid input.", 422, { fields: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) });
    if (e instanceof HttpError) return fail(e.message, e.status);
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return fail("That value is already in use (SKU or URL handle).", 409);
    console.error("[api] unexpected error:", e);
    return fail("Something went wrong on the server.", 500);
  }
}
export class HttpError extends Error { constructor(message: string, public status = 400) { super(message); } }
