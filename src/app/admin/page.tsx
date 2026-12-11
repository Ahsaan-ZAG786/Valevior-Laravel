import Link from "next/link";
import { loadDashboard } from "@/lib/dashboard";
import { RANGES, resolveRange } from "@/lib/range";
import { dateTime, gbp, num } from "@/lib/format";
import { orderRef } from "@/lib/orders/ref";
import { RevenueChart } from "@/components/admin/RevenueChart";

export const dynamic = "force-dynamic";
export const metadata = { title: "Overview | VALEVOIR Admin" };

type SP = { range?: string; from?: string; to?: string };

export default async function Overview(props: { searchParams: Promise<SP> }) {
  const searchParams = await props.searchParams;
  const r = resolveRange(searchParams.range, searchParams.from, searchParams.to);
  let d: Awaited<ReturnType<typeof loadDashboard>> | null = null;
  try {
    d = await loadDashboard(r.start, r.end, r.days);
  } catch (e) {
    console.error("[dashboard] query failed:", e); // details stay in server logs, never shown to the browser
  }

  return (
    <>
      <div className="row between wrap">
        <h1 className="page-title">Overview</h1>
        <form className="row wrap gap" method="get">
          <select name="range" defaultValue={r.key} aria-label="Date range">
            {Object.entries(RANGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input type="date" name="from" defaultValue={searchParams.from} aria-label="From date" />
          <input type="date" name="to" defaultValue={searchParams.to} aria-label="To date" />
          <button className="btn">Apply</button>
        </form>
      </div>

      {!d ? (
        <div className="card alert" role="alert">
          <b>Can’t load dashboard data.</b>
          <p>The database isn’t reachable. Check <code>DATABASE_URL</code>, make sure migrations have been applied, then refresh.</p>
        </div>
      ) : (
        <>
          <div className="grid stats">
            <Stat label="Total sales" value={gbp(d.salesPence)} note="Excludes cancelled and refunded" />
            <Stat label="Total orders" value={num(d.orders)} note="Excludes cancelled and refunded" />
            <Stat label="Pending" value={num(d.pending)} />
            <Stat label="Processing" value={num(d.processing)} note="Confirmed, processing, dispatched" />
            <Stat label="Completed" value={num(d.completed)} note="Delivered" />
            <Stat label="Cancelled" value={num(d.cancelled)} />
            <Stat label="Products" value={num(d.products)} />
            <Stat label="Low-stock variants" value={num(d.lowStock)} warn={d.lowStock > 0} />
          </div>

          <section className="card">
            <h2>Revenue</h2>
            <RevenueChart data={d.series} />
          </section>

          <div className="grid two">
            <section className="card">
              <h2>Recent orders</h2>
              {d.recent.length === 0 ? <Empty>No orders yet. They appear here once customers check out.</Empty> : (
                <table className="tbl">
                  <thead><tr><th>Order</th><th>Customer</th><th>Status</th><th>Payment</th><th className="r">Total</th></tr></thead>
                  <tbody>
                    {d.recent.map((o) => (
                      <tr key={o.id}>
                        <td><Link href={`/admin/orders/${o.id}`}><b>{orderRef(o.number)}</b></Link><br /><small className="mu">{dateTime(o.createdAt)}</small></td>
                        <td>{o.email}</td>
                        <td><span className="pill">{o.status.toLowerCase()}</span></td>
                        <td><span className="pill">{o.paymentStatus.toLowerCase().replace("_", " ")}</span></td>
                        <td className="r">{gbp(o.totalPence)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="card">
              <h2>Best-selling products</h2>
              {d.best.length === 0 ? <Empty>No sales in this period.</Empty> : (
                <table className="tbl">
                  <thead><tr><th>Product</th><th className="r">Units</th><th className="r">Revenue</th></tr></thead>
                  <tbody>
                    {d.best.map((b) => (
                      <tr key={b.sku}><td>{b.title}<br /><small className="mu">{b.sku}</small></td><td className="r">{num(b.qty)}</td><td className="r">{gbp(b.revenue)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          <section className="card">
            <h2>Recent customer activity</h2>
            {d.customers.length === 0 ? <Empty>No customers yet.</Empty> : (
              <table className="tbl">
                <thead><tr><th>Customer</th><th>Joined</th><th className="r">Orders</th></tr></thead>
                <tbody>
                  {d.customers.map((c) => (
                    <tr key={c.id}>
                      <td>{[c.firstName, c.lastName].filter(Boolean).join(" ") || c.email}<br /><small className="mu">{c.email}</small></td>
                      <td>{dateTime(c.createdAt)}</td><td className="r">{c._count.orders}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
      <p className="mu"><small>Date ranges use UTC day boundaries until the store time zone setting is built. <Link href="/admin/settings">Settings</Link></small></p>
    </>
  );
}

function Stat({ label, value, note, warn }: { label: string; value: string; note?: string; warn?: boolean }) {
  return (
    <div className={"card stat" + (warn ? " warn" : "")}>
      <span className="mu">{label}</span><b>{value}</b>{note && <small className="mu">{note}</small>}
    </div>
  );
}
const Empty = ({ children }: { children: React.ReactNode }) => <p className="empty-line mu">{children}</p>;
