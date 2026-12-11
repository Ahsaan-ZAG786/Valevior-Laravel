import { NextResponse } from "next/server";
import { fail, safely } from "@/lib/apiAuth";
import { getSetting } from "@/lib/settings";
import { placeOrder } from "@/lib/orders/checkout";

export const dynamic = "force-dynamic";
// Simple per-instance limit: CHECKOUT_RATE_LIMIT orders (default 10) per IP per hour. Use a shared store (database/Redis) if you run several instances.
const hits = new Map<string, number[]>();

export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const now = Date.now(), recent = (hits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= (Number(process.env.CHECKOUT_RATE_LIMIT) || 10)) return fail("Too many orders from this connection. Please try again later.", 429);
  return safely(async () => {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return fail("Invalid request.", 400);
    if ((body as { company?: string }).company) return NextResponse.json({ ok: true }); // honeypot: pretend success, create nothing
    const r = await placeOrder(body);
    if (!r.repeat) hits.set(ip, [...recent, now]);
    const payment = await getSetting("payment");
    return NextResponse.json({ ref: r.ref, number: r.number, totalPence: r.totalPence, paymentStatus: "UNPAID", message: payment.instructions }, { status: r.repeat ? 200 : 201 });
  });
}
