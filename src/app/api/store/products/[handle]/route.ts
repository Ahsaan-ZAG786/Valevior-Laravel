import { NextResponse } from "next/server";
import { storeProduct } from "@/lib/products/service";

export const dynamic = "force-dynamic";
export async function GET(_req: Request, ctx: { params: Promise<{ handle: string }> }) {
  const params = await ctx.params;
  try {
    const p = await storeProduct(params.handle);
    return p ? NextResponse.json(p, { headers: { "Cache-Control": "no-store" } }) : NextResponse.json({ error: "Not found." }, { status: 404 }); // drafts and archived products are 404
  } catch (e) {
    console.error("[store] product failed:", e);
    return NextResponse.json({ error: "Catalogue unavailable." }, { status: 503 });
  }
}
