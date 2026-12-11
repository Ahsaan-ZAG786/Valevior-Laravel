import { NextResponse } from "next/server";
import { guard, safely } from "@/lib/apiAuth";
import { listOrders } from "@/lib/orders/service";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => { const u = new URL(req.url).searchParams; return NextResponse.json(await listOrders({ q: u.get("q") ?? "", status: u.get("status") ?? "", payment: u.get("payment") ?? "", fulfilment: u.get("fulfilment") ?? "", from: u.get("from") ?? "", to: u.get("to") ?? "", sort: u.get("sort") ?? "", page: Number(u.get("page")) || 1 })); });
}
