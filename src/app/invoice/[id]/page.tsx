import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getOrder } from "@/lib/orders/service";
import { getSetting } from "@/lib/settings";
import { orderRef } from "@/lib/orders/ref";
import { dateOnly, gbp } from "@/lib/format";
import PrintButton from "@/components/admin/PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invoice", robots: { index: false } };
type Addr = { name?: string; line1?: string; line2?: string; city?: string; county?: string; postcode?: string };
const lines = (a: Addr) => [a.name, a.line1, a.line2, a.city, a.county, a.postcode, "United Kingdom"].filter(Boolean) as string[];

export default async function Invoice(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  await requireAdmin();
  const [o, store, tax] = await Promise.all([getOrder(params.id), getSetting("store"), getSetting("tax")]);
  if (!o) notFound();
  const ship = o.shippingAddress as Addr, bill = (o.billingAddress as Addr | null) ?? { ...ship };
  const included = o.subtotalPence + o.deliveryPence - o.discountPence === o.totalPence;
  return (
    <main className="invoice">
      <div className="row between no-print" style={{ marginBottom: 16 }}><a href={`/admin/orders/${o.id}`}>← Back to order</a><PrintButton /></div>
      <header className="row between wrap" style={{ alignItems: "flex-start" }}>
        <div><div className="wordmark">{store.name.toUpperCase()}</div>{store.addressLines.map((l, i) => <div key={i}>{l}</div>)}{store.email && <div>{store.email}</div>}{store.phone && <div>{store.phone}</div>}{store.taxNumber && <div>Tax number: {store.taxNumber}</div>}</div>
        <div className="r"><h1 style={{ fontSize: 28 }}>Invoice</h1><div>Order {orderRef(o.number)}</div><div>Date: {dateOnly(o.createdAt)}</div><div>Payment: {o.paymentStatus === "PAID" ? "Paid" : o.paymentStatus === "REFUNDED" ? "Refunded" : "Awaiting payment"}</div></div>
      </header>
      <div className="two-col" style={{ margin: "24px 0" }}><div><b>Bill to</b>{lines(bill).map((l, i) => <div key={i}>{l}</div>)}<div>{o.email}</div></div><div><b>Deliver to</b>{lines(ship).map((l, i) => <div key={i}>{l}</div>)}</div></div>
      <table className="tbl"><thead><tr><th>Item</th><th className="r">Price</th><th className="r">Qty</th><th className="r">Total</th></tr></thead>
        <tbody>{o.items.map((i) => <tr key={i.id}><td>{i.title}{i.sku && <><br /><small>{i.sku}</small></>}</td><td className="r">{gbp(i.pricePence)}</td><td className="r">{i.quantity}</td><td className="r">{gbp(i.pricePence * i.quantity)}</td></tr>)}</tbody></table>
      <dl className="totals"><div><dt>Subtotal</dt><dd>{gbp(o.subtotalPence)}</dd></div><div><dt>Delivery</dt><dd>{o.deliveryPence ? gbp(o.deliveryPence) : "Free"}</dd></div>
        {o.discountPence > 0 && <div><dt>Discount</dt><dd>−{gbp(o.discountPence)}</dd></div>}
        {o.taxPence > 0 && <div><dt>{included ? `Includes ${tax.label}` : tax.label}</dt><dd>{gbp(o.taxPence)}</dd></div>}
        <div className="grand"><dt>Total</dt><dd>{gbp(o.totalPence)}</dd></div></dl>
    </main>
  );
}
