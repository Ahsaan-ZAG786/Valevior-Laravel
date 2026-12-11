import { NextResponse } from "next/server";
import { fail, guard, safely } from "@/lib/apiAuth";
import { getOrder } from "@/lib/orders/service";

export const dynamic = "force-dynamic";
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const params = await ctx.params;
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => { const o = await getOrder(params.id); return o ? NextResponse.json(o) : fail("Order not found.", 404); });
}
