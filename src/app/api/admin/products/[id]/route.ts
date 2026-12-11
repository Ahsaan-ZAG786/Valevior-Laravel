import { NextResponse } from "next/server";
import { fail, guard, safely } from "@/lib/apiAuth";
import { deleteProducts, getProductForm, saveProduct } from "@/lib/products/service";
import { ProductIn } from "@/lib/products/schema";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  const params = await ctx.params;
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => { const p = await getProductForm(params.id); return p ? NextResponse.json(p) : fail("Product not found.", 404); });
}
export async function PATCH(req: Request, ctx: Ctx) {
  const params = await ctx.params;
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => NextResponse.json(await saveProduct(params.id, ProductIn.parse(await req.json()))));
}
export async function DELETE(req: Request, ctx: Ctx) {
  const params = await ctx.params;
  const g = await guard(req, ["OWNER", "ADMIN"]); if (g.res) return g.res;
  return safely(async () => (await deleteProducts([params.id])) ? NextResponse.json({ ok: true }) : fail("Product not found.", 404));
}
