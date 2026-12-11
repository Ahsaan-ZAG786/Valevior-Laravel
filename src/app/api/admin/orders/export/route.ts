import { guard, safely } from "@/lib/apiAuth";
import { csvResponse } from "@/lib/csv";
import { ordersCsv } from "@/lib/orders/service";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => { const u = new URL(req.url).searchParams; return csvResponse("orders.csv", await ordersCsv({ q: u.get("q") ?? "", status: u.get("status") ?? "", payment: u.get("payment") ?? "", fulfilment: u.get("fulfilment") ?? "", from: u.get("from") ?? "", to: u.get("to") ?? "", sort: u.get("sort") ?? "" })) as never; });
}
