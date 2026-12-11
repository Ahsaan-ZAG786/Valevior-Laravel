import { NextResponse } from "next/server";
import { guard, safely } from "@/lib/apiAuth";
import { duplicateProduct } from "@/lib/products/service";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const params = await ctx.params;
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => NextResponse.json(await duplicateProduct(params.id), { status: 201 }));
}
