// Demonstration products. Every one is tagged "demo", is vendor "VALEVOIR demo" and says so in its description.
// They are NOT real inventory: no certifications, reviews or performance claims. Safe to delete from the admin.
import { db } from "../src/lib/db";

type D = { handle: string; title: string; col: string; status?: "ACTIVE" | "DRAFT" | "ARCHIVED"; type: string; price: number; was?: number; stock: number; opts?: [string, string[]][] };
const DEMOS: D[] = [
  { handle: "demo-three-tier-heated-airer", title: "Demo Three-Tier Heated Airer", col: "tiered", type: "Heated airer", price: 14900, was: 18900, stock: 12, opts: [["Colour", ["Silver", "White"]]] },
  { handle: "demo-winged-heated-airer", title: "Demo Winged Heated Airer", col: "winged", type: "Heated airer", price: 4900, was: 6000, stock: 25 },
  { handle: "demo-slimline-heated-airer", title: "Demo Slimline Heated Airer", col: "slimline", type: "Heated airer", price: 5900, stock: 8 },
  { handle: "demo-heated-drying-pod", title: "Demo Heated Drying Pod", col: "pods", type: "Drying pod", price: 7900, was: 9900, stock: 2 },
  { handle: "demo-pod-conversion-kit", title: "Demo Pod Conversion Kit", col: "conversion", type: "Conversion kit", price: 5900, stock: 0 },
  { handle: "demo-airer-cover", title: "Demo Airer Cover", col: "accessories", type: "Accessory", price: 4500, stock: 30, opts: [["Size", ["Standard", "Large"]]] },
  { handle: "demo-compressor-dehumidifier", title: "Demo Compressor Dehumidifier", col: "compressor", type: "Dehumidifier", price: 18900, was: 22900, stock: 6, opts: [["Capacity", ["12L", "20L"]]] },
  { handle: "demo-desiccant-dehumidifier", title: "Demo Desiccant Dehumidifier", col: "desiccant", type: "Dehumidifier", price: 19900, stock: 5 },
  { handle: "demo-mini-dehumidifier", title: "Demo Mini Dehumidifier", col: "mini", type: "Dehumidifier", price: 3900, stock: 15 },
  { handle: "demo-moisture-trap", title: "Demo Moisture Trap", col: "traps", type: "Moisture trap", price: 1200, stock: 80, opts: [["Pack", ["Single", "Pack of 3"]]] },
  { handle: "demo-unfinished-draft-product", title: "Demo Draft Product (hidden)", col: "tiered", status: "DRAFT", type: "Heated airer", price: 9900, stock: 3 },
  { handle: "demo-archived-product", title: "Demo Archived Product (hidden)", col: "winged", status: "ARCHIVED", type: "Heated airer", price: 3900, stock: 1 },
];

async function main() {
  const cols = new Map((await db.collection.findMany({ select: { id: true, handle: true } })).map((c) => [c.handle, c.id]));
  if (!cols.size) throw new Error("No collections found. Run `npm run db:seed` first.");
  let made = 0;
  for (const [k, d] of DEMOS.entries()) {
    if (await db.product.findUnique({ where: { handle: d.handle } })) continue;
    const combos = d.opts ? d.opts[0][1].map((v) => ({ title: v, optionValues: { [d.opts![0][0]]: v } })) : [{ title: "Default", optionValues: {} }];
    await db.product.create({
      data: {
        handle: d.handle, title: d.title, status: d.status ?? "ACTIVE", vendor: "VALEVOIR demo", productType: d.type, tags: ["demo"],
        description: "<p>Demonstration product. Replace this with your own product details. It is not real inventory.</p>",
        options: d.opts ? d.opts.map(([name, values]) => ({ name, values })) : [],
        collections: { create: [{ collectionId: cols.get(d.col)!, position: 0 }] },
        variants: { create: combos.map((c, i) => ({ ...c, position: i, sku: `DEMO-${d.col.toUpperCase()}-${k + 1}${combos.length > 1 ? `-${i + 1}` : ""}`, pricePence: d.price + i * 500, comparePence: d.was ?? null, stock: d.stock, lowStockAt: 3 })) },
      },
    });
    made++;
  }
  console.log(`Demo products created: ${made} (${DEMOS.length - made} already existed).`);
}
main().catch((e) => { console.error(e.message ?? e); process.exit(1); }).finally(() => db.$disconnect());
