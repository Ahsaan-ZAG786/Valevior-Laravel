"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { DUMMY_HASH, endSession, startSession, verifyPassword } from "@/lib/auth";

export type LoginState = { error?: string };

const schema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  password: z.string().min(1, "Enter your password.").max(200),
});

// Simple per-instance limiter: 5 failed attempts per email+IP per 15 minutes.
// For multi-instance production hosting, move this to the database or Redis.
const fails = new Map<string, { n: number; until: number }>();
const WINDOW = 15 * 60_000, MAX = 5;

function limited(key: string) {
  const f = fails.get(key);
  if (f && f.until < Date.now()) fails.delete(key);
  return (fails.get(key)?.n ?? 0) >= MAX;
}
function recordFail(key: string) {
  const f = fails.get(key);
  fails.set(key, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + WINDOW });
}

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = schema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password } = parsed.data;

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const key = `${email}|${ip}`;
  if (limited(key)) return { error: "Too many attempts. Try again in 15 minutes." };

  let user;
  try {
    user = await db.adminUser.findUnique({ where: { email } });
  } catch (e) {
    console.error("[login] database error:", e);
    return { error: "The database is not reachable. Check DATABASE_URL and try again." };
  }

  // Always run a hash comparison so timing does not reveal whether the account exists.
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.active || !ok) {
    recordFail(key);
    return { error: "Incorrect email or password." };
  }

  fails.delete(key);
  await db.adminUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await startSession(user.id, user.role);

  const next = String(form.get("next") ?? "");
  // Only allow redirects to admin pages on this site (blocks open-redirect tricks like //evil.com).
  redirect(/^\/admin(\/[\w\-/]*)?$/.test(next) ? next : "/admin");
}

export async function logoutAction() {
  await endSession();
  redirect("/login");
}
