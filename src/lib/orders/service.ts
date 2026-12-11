import "server-only";
import { Prisma, type OrderStatus, type PaymentStatus, type FulfilmentStatus } from "@prisma/client";
import { z } from "zod";
import { db } from "../db";
import { HttpError } from "../apiAuth";
import { toCsv } from "../csv";
import { CAN_CANCEL, CAN_REFUND, NEXT_STATUS, STATUS_LABEL, TERMINAL, orderRef, refToNumber } from "./ref";

export const PAGE_SIZE = 20;
export type OrderListParams = { q?: string; status?: string; payment?: string; fulfilment?: string; from?: string; to?: string; sort?: string; page?: number };
const ST = ["PENDING", "CONFIRMED", "PROCESSING", "DISPATCHED", "DELIVERED", "CANCELLED", "REFUNDED"], PS = ["UNPAID", "PAID", "PARTIALLY_REFUNDED", "REFUNDED", "FAILED"], FS = ["UNFULFILLED", "FULFILLED"];
const day = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) ? new Date(s + "T00:00:00Z") : null);

function whereOf(p: OrderListParams): Prisma.OrderWhereInput {
  const and: Prisma.OrderWhereInput[] = [];
  const q = p.q?.trim();
  if (q) {
    const n = /^#?\d{4,}$/.test(q) ? refToNumber(q) : NaN;
    and.push({ OR: [
      ...(Number.isFinite(n) && n > 0 ? [{ number: n }] : []),
      { email: { contains: q, mode: "insensitive" } },
      { customer: { OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }] } },
      { trackingNumber: { contains: q, mode: "insensitive" } },
    ] });
  }
  if (ST.includes(p.status ?? "")) and.push({ status: p.status as OrderStatus });
  if (PS.includes(p.payment ?? "")) and.push({ paymentStatus: p.payment as PaymentStatus });
  if (FS.includes(p.fulfilment ?? "")) and.push({ fulfilment: p.fulfilment as FulfilmentStatus });
  const from = day(p.from), to = day(p.to);
  if (from) and.push({ createdAt: { gte: from } });
  if (to) and.push({ createdAt: { lt: new Date(to.getTime() + 86_400_000) } });
  return { AND: and };
}
const orderBy = (s?: string): Prisma.OrderOrderByWithRelationInput => (s === "oldest" ? { createdAt: "asc" } : s === "total_desc" ? { totalPence: "desc" } : s === "total_asc" ? { totalPence: "asc" } : { createdAt: "desc" });

export async function listOrders(p: OrderListParams) {
  const where = whereOf(p);
  const total = await db.order.count({ where });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.floor(p.page ?? 1) || 1), pages);
  const rows = await db.order.findMany({
    where, orderBy: orderBy(p.sort), skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
    select: { id: true, number: true, createdAt: true, email: true, status: true, paymentStatus: true, fulfilment: true, totalPence: true, shippingAddress: true, _count: { select: { items: true } }, items: { select: { quantity: true } } },
  });
  return { total, page, pages, rows: rows.map((r) => ({ id: r.id, ref: orderRef(r.number), createdAt: r.createdAt, email: r.email, name: String((r.shippingAddress as { name?: string })?.name ?? ""), status: r.status, paymentStatus: r.paymentStatus, fulfilment: r.fulfilment, totalPence: r.totalPence, units: r.items.reduce((a, i) => a + i.quantity, 0) })) };
}

export const getOrder = (id: string) => db.order.findUnique({ where: { id }, include: { items: true, payments: { orderBy: { createdAt: "asc" } }, events: { orderBy: { createdAt: "desc" }, include: { actor: { select: { name: true } } } }, customer: true } });

export async function ordersCsv(p: OrderListParams) {
  const orders = await db.order.findMany({ where: whereOf(p), orderBy: orderBy(p.sort), take: 5000, include: { items: true } });
  const pounds = (n: number) => (n / 100).toFixed(2);
  return toCsv([
    ["Order", "Date (UTC)", "Status", "Payment", "Fulfilment", "Email", "Name", "Phone", "Address", "Postcode", "Items", "Subtotal (£)", "Delivery (£)", "Discount (£)", "Tax included/added (£)", "Total (£)", "Carrier", "Tracking"],
    ...orders.map((o) => { const a = o.shippingAddress as Record<string, string>; return [orderRef(o.number), o.createdAt.toISOString(), o.status, o.paymentStatus, o.fulfilment, o.email, a.name, a.phone, [a.line1, a.line2, a.city, a.county].filter(Boolean).join(", "), a.postcode, o.items.map((i) => `${i.title} x${i.quantity}`).join("; "), pounds(o.subtotalPence), pounds(o.deliveryPence), pounds(o.discountPence), pounds(o.taxPence), pounds(o.totalPence), o.carrier ?? "", o.trackingNumber ?? ""]; }),
  ]);
}

/* ---------------- actions ---------------- */
export const ActionIn = z.discriminatedUnion("action", [
  z.object({ action: z.literal("set_status"), status: z.enum(["CONFIRMED", "PROCESSING", "DISPATCHED", "DELIVERED"]) }),
  z.object({ action: z.literal("mark_paid") }), z.object({ action: z.literal("mark_unpaid") }),
  z.object({ action: z.literal("mark_fulfilled") }), z.object({ action: z.literal("mark_unfulfilled") }),
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("refund"), restock: z.boolean().default(false) }),
  z.object({ action: z.literal("add_note"), note: z.string().trim().min(1, "Write a note first").max(2000) }),
  z.object({ action: z.literal("set_tracking"), carrier: z.string().trim().max(40).default(""), trackingNumber: z.string().trim().max(60).default("") }),
]);
export type ActionInput = z.infer<typeof ActionIn>;

type Tx = Prisma.TransactionClient;
/** Gives back whatever stock this order still holds. Safe to call twice: it works from the movement log, so it never restores more than was taken. */
async function restock(tx: Tx, orderId: string, reason: "ORDER_CANCELLED" | "ORDER_REFUNDED", note: string) {
  const sums = await tx.inventoryMovement.groupBy({ by: ["variantId"], where: { orderId }, _sum: { delta: true } });
  let units = 0;
  for (const s of sums) {
    const held = -(s._sum.delta ?? 0);
    if (held <= 0) continue;
    await tx.variant.update({ where: { id: s.variantId }, data: { stock: { increment: held } } });
    await tx.inventoryMovement.create({ data: { variantId: s.variantId, delta: held, reason, orderId, note } });
    units += held;
  }
  return units;
}

export async function applyAction(id: string, actorId: string, a: ActionInput) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${id} FOR UPDATE`; // one admin action at a time per order
    const o = await tx.order.findUnique({ where: { id } });
    if (!o) throw new HttpError("Order not found.", 404);
    const ev = (type: string, message: string) => tx.orderEvent.create({ data: { orderId: id, actorId, type, message } });
    const closed = TERMINAL.includes(o.status);
    if (closed && a.action !== "add_note") throw new HttpError(`This order is ${STATUS_LABEL[o.status].toLowerCase()} and can only be given notes.`, 409);
    const now = new Date();

    switch (a.action) {
      case "set_status": {
        if (!NEXT_STATUS[o.status].includes(a.status)) throw new HttpError(`An order that is ${STATUS_LABEL[o.status].toLowerCase()} can't be moved to ${STATUS_LABEL[a.status].toLowerCase()}.`, 409);
        const ful = a.status === "DISPATCHED" || a.status === "DELIVERED";
        await tx.order.update({ where: { id }, data: { status: a.status, ...(ful && o.fulfilment !== "FULFILLED" ? { fulfilment: "FULFILLED", fulfilledAt: now } : {}) } });
        await ev("STATUS_CHANGED", `Status changed from ${STATUS_LABEL[o.status]} to ${STATUS_LABEL[a.status]}.`);
        break;
      }
      case "mark_paid": {
        if (o.paymentStatus === "PAID") throw new HttpError("This order is already marked as paid.", 409);
        await tx.payment.create({ data: { orderId: id, provider: "manual", status: "PAID", amountPence: o.totalPence, testMode: false } });
        await tx.order.update({ where: { id }, data: { paymentStatus: "PAID", paidAt: now, ...(o.status === "PENDING" ? { status: "CONFIRMED" } : {}) } });
        await ev("PAYMENT_MARKED_PAID", "Marked as paid by an admin (payment recorded outside the website)." + (o.status === "PENDING" ? " Order confirmed." : ""));
        break;
      }
      case "mark_unpaid": {
        if (o.paymentStatus !== "PAID") throw new HttpError("Only paid orders can be marked as unpaid.", 409);
        await tx.payment.updateMany({ where: { orderId: id, status: "PAID" }, data: { status: "UNPAID" } });
        await tx.order.update({ where: { id }, data: { paymentStatus: "UNPAID", paidAt: null } });
        await ev("PAYMENT_MARKED_UNPAID", "Marked as unpaid by an admin.");
        break;
      }
      case "mark_fulfilled": case "mark_unfulfilled": {
        const to = a.action === "mark_fulfilled" ? "FULFILLED" : "UNFULFILLED";
        if (o.fulfilment === to) throw new HttpError(`This order is already ${to.toLowerCase()}.`, 409);
        await tx.order.update({ where: { id }, data: { fulfilment: to, fulfilledAt: to === "FULFILLED" ? now : null } });
        await ev("FULFILMENT_CHANGED", `Marked as ${to.toLowerCase()}.`);
        break;
      }
      case "cancel": {
        if (!CAN_CANCEL.includes(o.status)) throw new HttpError("Only orders that haven't been dispatched can be cancelled. Use refund for dispatched orders.", 409);
        const units = await restock(tx, id, "ORDER_CANCELLED", `Order ${orderRef(o.number)} cancelled`);
        await tx.order.update({ where: { id }, data: { status: "CANCELLED", cancelledAt: now } });
        await ev("ORDER_CANCELLED", `Order cancelled. ${units} unit${units === 1 ? "" : "s"} returned to stock.` + (o.paymentStatus === "PAID" ? " The order was paid: refund the customer with your payment provider, then use Refund to record it." : ""));
        break;
      }
      case "refund": {
        if (!CAN_REFUND.includes(o.status)) throw new HttpError("This order can't be refunded in its current status.", 409);
        if (o.paymentStatus !== "PAID") throw new HttpError("Only paid orders can be marked as refunded.", 409);
        await tx.payment.create({ data: { orderId: id, provider: "manual", status: "REFUNDED", amountPence: o.totalPence, testMode: false } });
        const units = a.restock ? await restock(tx, id, "ORDER_REFUNDED", `Order ${orderRef(o.number)} refunded`) : 0;
        await tx.order.update({ where: { id }, data: { status: "REFUNDED", paymentStatus: "REFUNDED" } });
        await ev("ORDER_REFUNDED", "Marked as refunded. This only records the refund: send the money back through your payment provider." + (a.restock ? ` ${units} unit${units === 1 ? "" : "s"} returned to stock.` : " Stock was not changed."));
        break;
      }
      case "add_note": await ev("NOTE_ADDED", a.note); break;
      case "set_tracking": {
        await tx.order.update({ where: { id }, data: { carrier: a.carrier || null, trackingNumber: a.trackingNumber || null } });
        await ev("TRACKING_UPDATED", a.trackingNumber ? `Tracking set: ${a.carrier ? a.carrier + " " : ""}${a.trackingNumber}.` : "Tracking removed.");
        break;
      }
    }
    return { ok: true };
  });
}

/* ---------------- payment provider webhook ---------------- */
export const WebhookIn = z.object({
  provider: z.string().trim().min(1).max(40), providerRef: z.string().trim().min(1).max(100),
  orderRef: z.string().trim().min(1).max(20), status: z.enum(["paid", "failed", "refunded"]), amountPence: z.number().int().min(0),
});
export async function applyPaymentEvent(w: z.infer<typeof WebhookIn>) {
  const number = refToNumber(w.orderRef);
  return db.$transaction(async (tx) => {
    const order = Number.isFinite(number) ? await tx.order.findUnique({ where: { number } }) : null;
    if (!order) throw new HttpError("Unknown order.", 404);
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${order.id} FOR UPDATE`;
    if (await tx.payment.findUnique({ where: { providerRef: w.providerRef } })) return { duplicate: true, rejected: undefined as string | undefined };
    const ev = (type: string, message: string) => tx.orderEvent.create({ data: { orderId: order.id, type, message } });
    const rec = (status: PaymentStatus) => tx.payment.create({ data: { orderId: order.id, provider: w.provider, providerRef: w.providerRef, status, amountPence: w.amountPence, testMode: false } });
    if (w.status === "paid") {
      // Rejections are returned (not thrown) so the explanatory timeline event is saved instead of rolled back.
      if (w.amountPence !== order.totalPence) { await ev("PAYMENT_MISMATCH", `${w.provider} reported a payment of ${(w.amountPence / 100).toFixed(2)} but the order total is ${(order.totalPence / 100).toFixed(2)}. Not marked as paid: check manually.`); return { duplicate: false, rejected: "Amount does not match the order total." as string | undefined }; }
      if (TERMINAL.includes(order.status)) { await ev("PAYMENT_ON_CLOSED_ORDER", `${w.provider} reported a payment for an order that is ${STATUS_LABEL[order.status].toLowerCase()}. Check manually.`); return { duplicate: false, rejected: "Order is closed." }; }
      await rec("PAID");
      await tx.order.update({ where: { id: order.id }, data: { paymentStatus: "PAID", paidAt: new Date(), ...(order.status === "PENDING" ? { status: "CONFIRMED" } : {}) } });
      await ev("PAYMENT_RECEIVED", `Payment received via ${w.provider} (${w.providerRef}).`);
    } else if (w.status === "failed") {
      await rec("FAILED");
      if (order.paymentStatus === "UNPAID") await tx.order.update({ where: { id: order.id }, data: { paymentStatus: "FAILED" } });
      await ev("PAYMENT_FAILED", `Payment attempt failed via ${w.provider}.`);
    } else {
      await rec("REFUNDED");
      await tx.order.update({ where: { id: order.id }, data: { paymentStatus: "REFUNDED" } });
      await ev("PAYMENT_REFUNDED", `Refund recorded by ${w.provider}. Update the order status and stock if needed.`);
    }
    return { duplicate: false, rejected: undefined as string | undefined };
  });
}
