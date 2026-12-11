import { NextResponse } from "next/server";
import { fail, guard, safely } from "@/lib/apiAuth";
import { ActionIn, applyAction } from "@/lib/orders/service";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const params = await ctx.params;
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => {
    const a = ActionIn.parse(await req.json());
    if ((a.action === "refund" || a.action === "mark_unpaid") && g.user.role === "STAFF") return fail("Only an owner or admin can do that.", 403);
    return NextResponse.json(await applyAction(params.id, g.user.id, a));
  });
}
