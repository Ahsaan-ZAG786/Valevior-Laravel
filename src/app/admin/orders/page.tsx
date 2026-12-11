import Link from "next/link";
import { listOrders } from "@/lib/orders/service";
import { FUL_LABEL, PAY_LABEL, STATUS_LABEL } from "@/lib/orders/ref";
import { dateTime, gbp } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Orders | VALEVOIR Admin" };
type SP = Record<string, string | undefined>;

export default async function OrdersPage(props: { searchParams: Promise<SP> }) {
  const searchParams = await props.searchParams;
  let data: Awaited<ReturnType<typeof listOrders>> | null = null;
  try { data = await listOrders({ ...searchParams, page: Number(searchParams.page) || 1 }); } catch (e) { console.error("[orders] list failed:", e); }
  const keys = ["q", "status", "payment", "fulfilment", "from", "to", "sort"] as const;
  const filtered = keys.some((k) => k !== "sort" && searchParams[k]);
  const qs = (extra: Record<string, string> = {}) => { const u = new URLSearchParams(); for (const k of keys) if (searchParams[k]) u.set(k, searchParams[k]!); for (const [k, v] of Object.entries(extra)) u.set(k, v); return u.toString(); };
  const opts = (m: Record<string, string>, all: string) => <><option value="">{all}</option>{Object.entries(m).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</>;

  return (
    <>
      <div className="row between wrap"><h1 className="page-title">Orders</h1><a className="btn" href={`/api/admin/orders/export?${qs()}`}>Export CSV</a></div>
      <form className="card row wrap gap filters" method="get" role="search">
        <input name="q" defaultValue={searchParams.q} placeholder="Search order number, email, name or tracking" aria-label="Search orders" className="grow" />
        <select name="status" defaultValue={searchParams.status ?? ""} aria-label="Status">{opts(STATUS_LABEL, "All statuses")}</select>
        <select name="payment" defaultValue={searchParams.payment ?? ""} aria-label="Payment">{opts(PAY_LABEL, "Any payment")}</select>
        <select name="fulfilment" defaultValue={searchParams.fulfilment ?? ""} aria-label="Fulfilment">{opts(FUL_LABEL, "Any fulfilment")}</select>
        <input type="date" name="from" defaultValue={searchParams.from} aria-label="From date" /><input type="date" name="to" defaultValue={searchParams.to} aria-label="To date" />
        <select name="sort" defaultValue={searchParams.sort ?? ""} aria-label="Sort"><option value="">Newest first</option><option value="oldest">Oldest first</option><option value="total_desc">Total: high to low</option><option value="total_asc">Total: low to high</option></select>
        <button className="btn">Apply</button>{filtered && <Link className="btn" href="/admin/orders">Clear</Link>}
      </form>
      {!data ? (
        <div className="card alert" role="alert"><b>Can’t load orders.</b><p>The database isn’t reachable or migrations haven’t been applied.</p></div>
      ) : data.total === 0 ? (
        <div className="card empty"><b>{filtered ? "No orders match these filters" : "No orders yet"}</b><p className="mu">{filtered ? "Try different filters." : "Orders placed on the storefront appear here."}</p></div>
      ) : (
        <>
          <p className="mu" aria-live="polite">{data.total} order{data.total === 1 ? "" : "s"}</p>
          <div className="card tcard"><table className="tbl ptable">
            <thead><tr><th>Order</th><th>Date</th><th>Customer</th><th className="r">Items</th><th className="r">Total</th><th>Payment</th><th>Fulfilment</th><th>Status</th></tr></thead>
            <tbody>{data.rows.map((o) => (
              <tr key={o.id}>
                <td><Link href={`/admin/orders/${o.id}`}><b>{o.ref}</b></Link></td><td className="nowrap">{dateTime(o.createdAt)}</td>
                <td>{o.name || "—"}<br /><small className="mu">{o.email}</small></td><td className="r">{o.units}</td><td className="r">{gbp(o.totalPence)}</td>
                <td><span className={"pill pay-" + o.paymentStatus.toLowerCase()}>{PAY_LABEL[o.paymentStatus]}</span></td>
                <td><span className={"pill ful-" + o.fulfilment.toLowerCase()}>{FUL_LABEL[o.fulfilment]}</span></td>
                <td><span className={"pill os-" + o.status.toLowerCase()}>{STATUS_LABEL[o.status]}</span></td>
              </tr>))}</tbody>
          </table></div>
          <nav className="pager row between" aria-label="Pagination">
            {data.page > 1 ? <Link className="btn" href={`/admin/orders?${qs({ page: String(data.page - 1) })}`}>← Previous</Link> : <span />}
            <span className="mu">Page {data.page} of {data.pages}</span>
            {data.page < data.pages ? <Link className="btn" href={`/admin/orders?${qs({ page: String(data.page + 1) })}`}>Next →</Link> : <span />}
          </nav>
        </>
      )}
    </>
  );
}
