import "server-only";
import { z } from "zod";
import { db } from "../db";
import { HttpError } from "../apiAuth";
import { getSetting, totals } from "../settings";
import { orderRef } from "./ref";

const UK_POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i;
const addr = z.object({
  line1: z.string().trim().min(1, "Enter the first line of the address").max(100),
  line2: z.string().trim().max(100).optional().default(""),
  city: z.string().trim().min(1, "Enter the town or city").max(60),
  county: z.string().trim().max(60).optional().default(""),
  postcode: z.string().trim().regex(UK_POSTCODE, "Enter a valid UK postcode"),
});
export const CheckoutIn = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  name: z.string().trim().min(1, "Enter your name").max(100),
  phone: z.string().trim().max(25).regex(/^[0-9+() \-]*$/, "Enter a valid phone number").optional().default(""),
  shipping: addr,
  billing: addr.nullish(),
  marketingOptIn: z.boolean().optional().default(false),
  idempotencyKey: z.string().trim().min(8).max(80),
  items: z.array(z.object({ variantId: z.string().min(1), quantity: z.number().int().min(1, "Quantity must be at least 1").max(20, "You can order up to 20 of one item") })).min(1, "Your basket is empty").max(30),
  company: z.string().max(0).optional(), // honeypot: real shoppers never fill this in
});

export const normalisePostcode = (p: string) => { const s = p.replace(/\s+/g, "").toUpperCase(); return `${s.slice(0, -3)} ${s.slice(-3)}`; };
const cleanAddr = (a: z.infer<typeof addr>) => ({ ...a, postcode: normalisePostcode(a.postcode), country: "GB" });

/** Creates an order from a basket. Prices, stock, delivery and tax are all recomputed here; nothing is trusted from the browser. */
export async function placeOrder(raw: unknown) {
  const d = CheckoutIn.parse(raw);
  const [delivery, tax] = await Promise.all([getSetting("delivery"), getSetting("tax")]);

  return db.$transaction(async (tx) => {
    const again = await tx.order.findUnique({ where: { idempotencyKey: d.idempotencyKey } });
    if (again) return { number: again.number, ref: orderRef(again.number), totalPence: again.totalPence, repeat: true };

    const want = new Map<string, number>();
    for (const i of d.items) want.set(i.variantId, (want.get(i.variantId) ?? 0) + i.quantity);
    const variants = await tx.variant.findMany({ where: { id: { in: [...want.keys()] } }, include: { product: { select: { title: true, status: true } } } });
    const byId = new Map(variants.map((v) => [v.id, v]));

    const lines = [];
    for (const [id, qty] of want) {
      const v = byId.get(id);
      if (!v || !v.enabled || v.product.status !== "ACTIVE") throw new HttpError("An item in your basket is no longer available. Please refresh the page and check your basket.", 409);
      const name = v.product.title + (/^default/i.test(v.title) ? "" : ` (${v.title})`);
      if (v.trackStock) {
        // One atomic statement: it only succeeds if enough stock is left (or backorders are allowed), so two shoppers can't both take the last unit.
        const r = await tx.variant.updateMany({ where: { id, OR: [{ allowBackorder: true }, { stock: { gte: qty } }] }, data: { stock: { decrement: qty } } });
        if (r.count === 0) {
          const left = Math.max(0, (await tx.variant.findUnique({ where: { id }, select: { stock: true } }))?.stock ?? 0);
          throw new HttpError(left > 0 ? `Only ${left} of “${name}” left in stock.` : `“${name}” is out of stock.`, 409);
        }
      }
      lines.push({ v, qty, name });
    }

    const subtotal = lines.reduce((a, l) => a + l.v.pricePence * l.qty, 0);
    const t = totals(subtotal, delivery, tax);
    const customer = await tx.customer.upsert({
      where: { email: d.email },
      update: { phone: d.phone || undefined, ...(d.marketingOptIn ? { marketingOptIn: true } : {}) },
      create: { email: d.email, firstName: d.name.split(" ")[0], lastName: d.name.split(" ").slice(1).join(" ") || null, phone: d.phone || null, marketingOptIn: d.marketingOptIn },
    });
    const ship = { name: d.name, phone: d.phone, ...cleanAddr(d.shipping) };
    await tx.address.create({ data: { customerId: customer.id, line1: ship.line1, line2: ship.line2 || null, city: ship.city, county: ship.county || null, postcode: ship.postcode, phone: d.phone || null } });

    const order = await tx.order.create({
      data: {
        customerId: customer.id, email: d.email, idempotencyKey: d.idempotencyKey,
        subtotalPence: subtotal, deliveryPence: t.delivery, taxPence: t.tax, totalPence: t.total,
        shippingAddress: ship, billingAddress: d.billing ? { name: d.name, ...cleanAddr(d.billing) } : undefined,
        items: { create: lines.map((l) => ({ variantId: l.v.id, title: l.name, sku: l.v.sku ?? "", pricePence: l.v.pricePence, quantity: l.qty })) },
        events: { create: [{ type: "ORDER_PLACED", message: "Order placed on the storefront. Payment not yet received." }] },
      },
    });
    for (const l of lines) if (l.v.trackStock) await tx.inventoryMovement.create({ data: { variantId: l.v.id, delta: -l.qty, reason: "ORDER_PLACED", orderId: order.id, note: `Order ${orderRef(order.number)}` } });
    return { number: order.number, ref: orderRef(order.number), totalPence: order.totalPence, repeat: false };
  });
}
