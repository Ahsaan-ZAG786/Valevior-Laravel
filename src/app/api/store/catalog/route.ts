import { NextResponse } from "next/server";
import { storeCatalog } from "@/lib/products/service";

export const dynamic = "force-dynamic";
// Public, read-only. Only ACTIVE products and PUBLISHED collections are returned. Exact stock counts are never exposed.
export async function GET() {
  try {
    return NextResponse.json(await storeCatalog(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[store] catalog failed:", e);
    return NextResponse.json({ error: "Catalogue unavailable." }, { status: 503 });
  }
}
