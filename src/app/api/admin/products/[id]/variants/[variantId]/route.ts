import { NextResponse } from "next/server";
import { guard, safely } from "@/lib/apiAuth";
import { VariantIn } from "@/lib/products/schema";
import { patchVariant, removeVariant } from "@/lib/products/service";

type Ctx = { params: Promise<{ id: string; variantId: string }> };
const Patch = VariantIn.pick({ title: true, price: true, compareAt: true, cost: true, sku: true, barcode: true, stock: true, enabled: true }).partial().strict();

export async function PATCH(req: Request, ctx: Ctx) {
  const params = await ctx.params;
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => {
    const patch = Patch.parse(await req.json());
    const v = await patchVariant(params.id, params.variantId, patch as Parameters<typeof patchVariant>[2]);
    return NextResponse.json({ id: v.id, stock: v.stock });
  });
}
export async function DELETE(req: Request, ctx: Ctx) {
  const params = await ctx.params;
  const g = await guard(req, ["OWNER", "ADMIN"]); if (g.res) return g.res;
  return safely(async () => { await removeVariant(params.id, params.variantId); return NextResponse.json({ ok: true }); });
}
