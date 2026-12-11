import { guard, safely } from "@/lib/apiAuth";
import { csvResponse } from "@/lib/csv";
import { inventoryCsv } from "@/lib/inventory";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => csvResponse("stock-report.csv", await inventoryCsv()) as never);
}
