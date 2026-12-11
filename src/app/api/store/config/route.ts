import { NextResponse } from "next/server";
import { getSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";
// Public: only what the storefront needs to show delivery, tax and payment wording.
export async function GET() {
  try {
    const [store, delivery, tax, payment] = await Promise.all([getSetting("store"), getSetting("delivery"), getSetting("tax"), getSetting("payment")]);
    return NextResponse.json({ storeName: store.name, delivery, tax, paymentInstructions: payment.instructions, demoPayments: process.env.DEMO_PAYMENTS === "true" }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { console.error("[store] config failed:", e); return NextResponse.json({ error: "Unavailable." }, { status: 503 }); }
}
