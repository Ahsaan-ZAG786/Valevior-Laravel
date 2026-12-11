import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { fail, safely, HttpError } from "@/lib/apiAuth";
import { orderRef, refToNumber } from "@/lib/orders/ref";

export const dynamic = "force-dynamic";

/**
 * DEMO PAYMENT: marks an order as paid WITHOUT taking any money.
 * - Only works when DEMO_PAYMENTS="true" is set in .env (otherwise this route does not exist).
 * - Never receives card numbers, expiry or CVC. The browser only sends the order ref and which
 *   well-known TEST card was used (last 4 digits of the public test numbers), nothing else.
 * - Every record it writes is flagged provider "demo" and testMode true.
 * Turn DEMO_PAYMENTS off before taking real orders.
 */
const In = z.object({ ref: z.string().min(2).max(20), testCard: z.enum(["4242", "4444"]) });

export async function POST(req: Request) {
  if (process.env.DEMO_PAYMENTS !== "true") return new NextResponse(null, { status: 404 });
  return safely(async () => {
    const body = await req.json().catch(() => null);
    const d = In.parse(body);
    const number = refToNumber(d.ref);
    if (!Number.isFinite(number) || number <= 0) throw new HttpError("Order not found.", 404);

    const done = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Order" WHERE "number" = ${number} FOR UPDATE`;
      const o = await tx.order.findUnique({ where: { number } });
      if (!o) throw new HttpError("Order not found.", 404);
      if (o.paymentStatus === "PAID") return { ref: orderRef(o.number), already: true };
      if (o.status !== "PENDING") throw new HttpError("This order can no longer be paid.", 409);
      await tx.payment.create({ data: { orderId: o.id, provider: "demo", providerRef: `demo_${o.id}`, status: "PAID", amountPence: o.totalPence, testMode: true } });
      await tx.order.update({ where: { id: o.id }, data: { paymentStatus: "PAID", paidAt: new Date(), status: "CONFIRMED" } });
      await tx.orderEvent.create({ data: { orderId: o.id, type: "PAYMENT_DEMO", message: `DEMO payment (test card ending ${d.testCard}). No real money was taken.` } });
      return { ref: orderRef(o.number), already: false };
    });
    return NextResponse.json({ ok: true, paymentStatus: "PAID", demo: true, ...done });
  });
}
