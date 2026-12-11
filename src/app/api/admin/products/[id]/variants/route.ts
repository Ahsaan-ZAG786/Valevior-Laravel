import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, guard, safely } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { VariantIn } from "@/lib/products/schema";
import { penceToStr, toPence } from "@/lib/units";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  const params = await ctx.params;
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => {
    const vs = await db.variant.findMany({ where: { productId: params.id }, orderBy: { position: "asc" } });
    return NextResponse.json(vs.map((v) => ({ id: v.id, title: v.title, optionValues: v.optionValues, price: penceToStr(v.pricePence), compareAt: penceToStr(v.comparePence), cost: penceToStr(v.costPence), sku: v.sku ?? "", barcode: v.barcode ?? "", stock: v.stock, enabled: v.enabled })));
  });
}
export async function POST(req: Request, ctx: Ctx) {
  const params = await ctx.params;
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => {
    const v = VariantIn.omit({ id: true, imageMediaId: true }).extend({ imageMediaId: z.never().optional() }).parse(await req.json());
    const p = await db.product.findUnique({ where: { id: params.id }, select: { id: true, variants: { take: 1, select: { trackStock: true, lowStockAt: true, allowBackorder: true } }, _count: { select: { variants: true } } } });
    if (!p) return fail("Product not found.", 404);
    if (v.sku && (await db.variant.findFirst({ where: { sku: v.sku.trim() } }))) return fail("That SKU is already in use.", 409);
    const base = p.variants[0];
    const created = await db.variant.create({ data: { productId: p.id, title: v.title, optionValues: v.optionValues, position: p._count.variants, enabled: v.enabled, pricePence: toPence(v.price) ?? 0, comparePence: toPence(v.compareAt), costPence: toPence(v.cost), sku: v.sku?.trim() || null, barcode: v.barcode?.trim() || null, stock: v.stock, trackStock: base?.trackStock ?? true, lowStockAt: base?.lowStockAt ?? 3, allowBackorder: base?.allowBackorder ?? false } });
    if (v.stock > 0) await db.inventoryMovement.create({ data: { variantId: created.id, delta: v.stock, reason: "MANUAL_ADJUSTMENT", note: "Initial stock" } });
    return NextResponse.json({ id: created.id }, { status: 201 });
  });
}
