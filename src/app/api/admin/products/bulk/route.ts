import { NextResponse } from "next/server";
import { fail, guard, safely } from "@/lib/apiAuth";
import { bulkAction } from "@/lib/products/service";
import { BulkIn } from "@/lib/products/schema";

export async function POST(req: Request) {
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => {
    const b = BulkIn.parse(await req.json());
    if (b.action === "delete" && g.user.role === "STAFF") return fail("You don't have permission to delete products.", 403);
    if (b.action === "set_stock" && !b.stock) return fail("Enter a quantity.", 422);
    return NextResponse.json(await bulkAction(b.ids, b.action, b.stock));
  });
}
