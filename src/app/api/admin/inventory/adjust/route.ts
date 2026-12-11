import { NextResponse } from "next/server";
import { guard, safely } from "@/lib/apiAuth";
import { AdjustIn, adjustStock } from "@/lib/inventory";

export async function POST(req: Request) {
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => NextResponse.json(await adjustStock(AdjustIn.parse(await req.json()))));
}
