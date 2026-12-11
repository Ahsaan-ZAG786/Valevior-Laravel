import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { fail, safely } from "@/lib/apiAuth";
import { WebhookIn, applyPaymentEvent } from "@/lib/orders/service";

export const dynamic = "force-dynamic";

/**
 * Integration point for a payment provider.
 * Expects a JSON body {provider, providerRef, orderRef, status: "paid"|"failed"|"refunded", amountPence}
 * signed with HMAC-SHA256 (hex) using PAYMENT_WEBHOOK_SECRET in the "X-Signature" header ("sha256=<hex>").
 * A real provider (e.g. Stripe) sends its own format, so a small adapter that verifies the provider's signature
 * and maps its event to this shape is still needed. That adapter is NOT written yet.
 */
export async function POST(req: Request) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) return fail("Payment webhook is not configured.", 503);
  const raw = await req.text();
  const given = (req.headers.get("x-signature") ?? "").replace(/^sha256=/, "");
  const want = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  const a = Buffer.from(given.padEnd(want.length, "0").slice(0, want.length)), b = Buffer.from(want);
  if (given.length !== want.length || !crypto.timingSafeEqual(a, b)) return fail("Invalid signature.", 401);
  return safely(async () => {
    let json: unknown; try { json = JSON.parse(raw); } catch { return fail("Invalid JSON.", 400); }
    const r = await applyPaymentEvent(WebhookIn.parse(json));
    return r.rejected ? fail(r.rejected, 409) : NextResponse.json({ duplicate: r.duplicate });
  });
}
