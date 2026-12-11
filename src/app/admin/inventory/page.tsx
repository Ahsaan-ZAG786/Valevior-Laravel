import Link from "next/link";
import { listInventory } from "@/lib/inventory";
import InventoryTable from "@/components/admin/InventoryTable";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inventory | VALEVOIR Admin" };

export default async function InventoryPage(props: { searchParams: Promise<{ q?: string; state?: string; page?: string }> }) {
  const searchParams = await props.searchParams;
  let data: Awaited<ReturnType<typeof listInventory>> | null = null;
  try { data = await listInventory({ q: searchParams.q, state: searchParams.state, page: Number(searchParams.page) || 1 }); } catch (e) { console.error("[inventory] failed:", e); }
  const filtered = !!(searchParams.q || searchParams.state);
  const link = (page: number) => { const u = new URLSearchParams(); if (searchParams.q) u.set("q", searchParams.q); if (searchParams.state) u.set("state", searchParams.state); u.set("page", String(page)); return `/admin/inventory?${u}`; };
  return (
    <>
      <div className="row between wrap"><h1 className="page-title">Inventory</h1><a className="btn" href="/api/admin/inventory/export">Export stock report (CSV)</a></div>
      <form className="card row wrap gap filters" method="get" role="search">
        <input name="q" defaultValue={searchParams.q} placeholder="Search product, variant, SKU or barcode" aria-label="Search inventory" className="grow" />
        <select name="state" defaultValue={searchParams.state ?? ""} aria-label="Stock state"><option value="">All stock levels</option><option value="in">In stock</option><option value="low">Low stock</option><option value="out">Out of stock</option></select>
        <button className="btn">Apply</button>{filtered && <Link className="btn" href="/admin/inventory">Clear</Link>}
      </form>
      {!data ? <div className="card alert" role="alert"><b>Can’t load inventory.</b><p>The database isn’t reachable or migrations haven’t been applied.</p></div>
        : data.total === 0 ? <div className="card empty"><b>{filtered ? "Nothing matches these filters" : "No products yet"}</b><p className="mu">{filtered ? "Try different filters." : "Add products first, then manage their stock here."}</p></div>
        : <>
          <p className="mu" aria-live="polite">{data.total} variant{data.total === 1 ? "" : "s"}</p>
          <InventoryTable rows={data.rows} />
          <nav className="pager row between" aria-label="Pagination">
            {data.page > 1 ? <Link className="btn" href={link(data.page - 1)}>← Previous</Link> : <span />}<span className="mu">Page {data.page} of {data.pages}</span>
            {data.page < data.pages ? <Link className="btn" href={link(data.page + 1)}>Next →</Link> : <span />}
          </nav></>}
    </>
  );
}
