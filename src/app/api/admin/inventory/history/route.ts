import { NextResponse } from "next/server";
import { fail, guard, safely } from "@/lib/apiAuth";
import { stockHistory } from "@/lib/inventory";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => { const id = new URL(req.url).searchParams.get("variantId"); return id ? NextResponse.json(await stockHistory(id)) : fail("variantId is required.", 422); });
}
