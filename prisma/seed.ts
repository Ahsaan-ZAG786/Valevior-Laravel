// Creates (or updates) the first OWNER admin from ADMIN_SEED_EMAIL / ADMIN_SEED_PASSWORD.
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";
import { COLLECTIONS } from "./collections";

async function main() {
  const email = process.env.ADMIN_SEED_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_SEED_PASSWORD;
  if (!email || !password) throw new Error("Set ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD in .env first.");
  if (password.length < 12) throw new Error("ADMIN_SEED_PASSWORD must be at least 12 characters.");
  const passwordHash = await bcrypt.hash(password, 12);
  await db.adminUser.upsert({
    where: { email },
    update: { passwordHash, role: "OWNER", active: true },
    create: { email, name: "Owner", passwordHash, role: "OWNER" },
  });
  console.log(`Admin ready: ${email} (OWNER). You can remove ADMIN_SEED_PASSWORD from .env now.`);
  // The ten VALEVOIR collections. Existing ones keep any edits you made (only created if missing).
  for (const [i, [handle, title, description]] of COLLECTIONS.entries()) {
    await db.collection.upsert({ where: { handle }, update: {}, create: { handle, title, description, position: i, status: "PUBLISHED" } });
  }
  console.log(`Collections ready: ${COLLECTIONS.length}`);
}
main().catch((e) => { console.error(e.message ?? e); process.exit(1); }).finally(() => db.$disconnect());
