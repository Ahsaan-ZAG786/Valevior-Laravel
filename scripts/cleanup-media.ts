// Lists (default) or deletes (--delete) uploaded files that nothing uses and are older than 24 hours,
// e.g. images uploaded in the product form and then abandoned.
import { db } from "../src/lib/db";
import { deleteStored } from "../src/lib/storage";

async function main() {
  const del = process.argv.includes("--delete");
  const cutoff = new Date(Date.now() - 24 * 3600_000);
  const rows = await db.media.findMany({ where: { createdAt: { lt: cutoff }, productImages: { none: {} }, variantImages: { none: {} } } });
  const unused = [];
  for (const m of rows) if ((await db.collection.count({ where: { imageId: m.id } })) === 0) unused.push(m);
  console.log(`${unused.length} unused file(s) older than 24h.`);
  for (const m of unused) {
    console.log(`${del ? "deleting" : "would delete"}: ${m.id} ${m.url}`);
    if (del) { await db.media.delete({ where: { id: m.id } }); await deleteStored(m); }
  }
  if (!del && unused.length) console.log("Run again with --delete to remove them.");
}
main().catch((e) => { console.error(e.message ?? e); process.exit(1); }).finally(() => db.$disconnect());
