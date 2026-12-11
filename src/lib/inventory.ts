import "server-only";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { HttpError } from "./apiAuth";
import { toCsv } from "./csv";
import { orderRef } from "./orders/ref";

export const INV_PAGE = 25;
export type InvState = "in" | "low" | "out" | "untracked";
const stateOf = (v: { trackStock: boolean; stock: number; lowStockAt: number }): InvState => (!v.trackStock ? "untracked" : v.stock <= 0 ? "out" : v.stock <= v.lowStockAt ? "low" : "in");

export async function listInventory(p: { q?: string; state?: string; page?: number }) {
  const and: Prisma.VariantWhereInput[] = [];
  const q = p.q?.trim();
  if (q) and.push({ OR: [{ sku: { contains: q, mode: "insensitive" } }, { barcode: { contains: q, mode: "insensitive" } }, { title: { contains: q, mode: "insensitive" } }, { product: { title: { contains: q, mode: "insensitive" } } }] });
  if (p.state === "out") and.push({ trackStock: true, stock: { lte: 0 } });
  if (p.state === "low") { const ids = await db.$queryRaw<{ id: string }[]>`SELECT id FROM "Variant" WHERE "trackStock" AND stock > 0 AND stock <= "lowStockAt"`; and.push({ id: { in: ids.map((x) => x.id) } }); }
  if (p.state === "in") and.push({ OR: [{ trackStock: false }, { stock: { gt: 0 } }] });
  const where: Prisma.VariantWhereInput = { AND: and };
  const total = await db.variant.count({ where });
  const pages = Math.max(1, Math.ceil(total / INV_PAGE));
  const page = Math.min(Math.max(1, Math.floor(p.page ?? 1) || 1), pages);
  const rows = await db.variant.findMany({ where, orderBy: [{ product: { title: "asc" } }, { position: "asc" }], skip: (page - 1) * INV_PAGE, take: INV_PAGE, include: { product: { select: { id: true, title: true, status: true } } } });
  return { total, page, pages, rows: rows.map((v) => ({ id: v.id, productId: v.product.id, product: v.product.title, status: v.product.status, variant: /^default/i.test(v.title) ? "" : v.title, sku: v.sku ?? "", stock: v.stock, lowStockAt: v.lowStockAt, trackStock: v.trackStock, state: stateOf(v) })) };
}

export const AdjustIn = z.object({ variantId: z.string().min(1), mode: z.enum(["set", "add"]), quantity: z.number().int().min(-1_000_000).max(1_000_000), note: z.string().trim().max(200).default("") });
export async function adjustStock(d: z.infer<typeof AdjustIn>) {
  return db.$transaction(async (tx) => {
    const v = await tx.variant.findUnique({ where: { id: d.variantId } });
    if (!v) throw new HttpError("Variant not found.", 404);
    if (!v.trackStock) throw new HttpError("Inventory tracking is switched off for this product.", 409);
    const next = d.mode === "set" ? d.quantity : v.stock + d.quantity;
    if (next < 0) throw new HttpError("Stock can't go below zero.", 422);
    if (next === v.stock) return { stock: next, delta: 0 };
    await tx.variant.update({ where: { id: v.id }, data: { stock: next } });
    await tx.inventoryMovement.create({ data: { variantId: v.id, delta: next - v.stock, reason: "MANUAL_ADJUSTMENT", note: d.note || "Manual adjustment" } });
    return { stock: next, delta: next - v.stock };
  });
}

export async function stockHistory(variantId: string) {
  const rows = await db.inventoryMovement.findMany({ where: { variantId }, orderBy: { createdAt: "desc" }, take: 50 });
  const orders = await db.order.findMany({ where: { id: { in: rows.map((r) => r.orderId).filter((x): x is string => !!x) } }, select: { id: true, number: true } });
  const num = new Map(orders.map((o) => [o.id, o.number]));
  return rows.map((r) => ({ id: r.id, at: r.createdAt.toISOString(), delta: r.delta, reason: r.reason, note: r.note ?? "", order: r.orderId && num.has(r.orderId) ? orderRef(num.get(r.orderId)!) : null }));
}

export async function inventoryCsv() {
  const vs = await db.variant.findMany({ orderBy: [{ product: { title: "asc" } }, { position: "asc" }], take: 10000, include: { product: { select: { title: true, status: true } } } });
  return toCsv([["Product", "Variant", "SKU", "Barcode", "Product status", "Tracked", "Stock", "Low-stock threshold", "State"], ...vs.map((v) => [v.product.title, v.title, v.sku ?? "", v.barcode ?? "", v.product.status, v.trackStock ? "yes" : "no", v.stock, v.lowStockAt, stateOf(v)])]);
}
