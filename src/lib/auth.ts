import "server-only";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { SESSION_COOKIE, SESSION_MAX_AGE, signSession, verifySession } from "./session";

export const hashPassword = (plain: string) => bcrypt.hash(plain, 12);
export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);
// Used to keep response time similar when the email does not exist (avoids account enumeration).
export const DUMMY_HASH = bcrypt.hashSync("valevoir-dummy-password", 12);

export async function startSession(uid: string, role: "OWNER" | "ADMIN" | "STAFF") {
  (await cookies()).set(SESSION_COOKIE, await signSession({ uid, role }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export const endSession = async () => (await cookies()).delete(SESSION_COOKIE);

/** Returns the signed-in, still-active admin, or null. Re-checks the database so deactivation takes effect immediately. */
export async function getAdmin() {
  const s = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!s) return null;
  const user = await db.adminUser.findUnique({
    where: { id: s.uid },
    select: { id: true, email: true, name: true, role: true, active: true },
  });
  return user && user.active ? user : null;
}

export async function requireAdmin() {
  const u = await getAdmin();
  if (!u) redirect("/login");
  return u;
}
