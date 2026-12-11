import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { listProducts } from "@/lib/products/service";
import ProductsTable from "@/components/admin/ProductsTable";

export const dynamic = "force-dynamic";
export const metadata = { title: "Products | VALEVOIR Admin" };
type SP = { q?: string; status?: string; collection?: string; stock?: string; sort?: string; page?: string };

export default async function ProductsPage(props: { searchParams: Promise<SP> }) {
  const searchParams = await props.searchParams;
  const user = await requireAdmin();
  const params = { q: searchParams.q, status: searchParams.status, collection: searchParams.collection, stock: searchParams.stock, sort: searchParams.sort, page: Number(searchParams.page) || 1 };
  let data: Awaited<ReturnType<typeof listProducts>> | null = null;
  let collections: { id: string; title: string }[] = [];
  try {
    [data, collections] = await Promise.all([listProducts(params), db.collection.findMany({ orderBy: [{ position: "asc" }, { title: "asc" }], select: { id: true, title: true } })]);
  } catch (e) { console.error("[products] list failed:", e); }

  const filtered = !!(searchParams.q || searchParams.status || searchParams.collection || searchParams.stock);
  const link = (page: number) => { const u = new URLSearchParams(); for (const [k, v] of Object.entries(searchParams)) if (v && k !== "page") u.set(k, v); u.set("page", String(page)); return `/admin/products?${u}`; };

  return (
    <>
      <div className="row between wrap"><h1 className="page-title">Products</h1><Link className="btn primary" href="/admin/products/new">Add product</Link></div>
      <form className="card row wrap gap filters" method="get" role="search">
        <input name="q" defaultValue={searchParams.q} placeholder="Search title, SKU, vendor or tag" aria-label="Search products" className="grow" />
        <select name="status" defaultValue={searchParams.status ?? ""} aria-label="Status"><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="DRAFT">Draft</option><option value="ARCHIVED">Archived</option></select>
        <select name="collection" defaultValue={searchParams.collection ?? ""} aria-label="Category"><option value="">All categories</option>{collections.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
        <select name="stock" defaultValue={searchParams.stock ?? ""} aria-label="Inventory"><option value="">Any inventory</option><option value="in">In stock</option><option value="low">Low stock</option><option value="out">Out of stock</option></select>
        <select name="sort" defaultValue={searchParams.sort ?? ""} aria-label="Sort"><option value="">Newest first</option><option value="created_asc">Oldest first</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option></select>
        <button className="btn">Apply</button>{filtered && <Link className="btn" href="/admin/products">Clear</Link>}
      </form>

      {!data ? (
        <div className="card alert" role="alert"><b>Can’t load products.</b><p>The database isn’t reachable or migrations haven’t been applied. Check <code>DATABASE_URL</code> and run <code>npx prisma migrate deploy</code>.</p></div>
      ) : data.total === 0 ? (
        <div className="card empty">
          <b>{filtered ? "No products match these filters" : "No products yet"}</b>
          <p className="mu">{filtered ? "Try a different search or clear the filters." : "Add your first product, or run the demo seed to see how the shop looks."}</p>
          {!filtered && <Link className="btn primary" href="/admin/products/new">Add product</Link>}
        </div>
      ) : (
        <>
          <p className="mu" aria-live="polite">{data.total} product{data.total === 1 ? "" : "s"}</p>
          <ProductsTable rows={data.rows} canDelete={user.role !== "STAFF"} />
          <nav className="pager row between" aria-label="Pagination">
            {data.page > 1 ? <Link className="btn" href={link(data.page - 1)}>← Previous</Link> : <span />}
            <span className="mu">Page {data.page} of {data.pages}</span>
            {data.page < data.pages ? <Link className="btn" href={link(data.page + 1)}>Next →</Link> : <span />}
          </nav>
        </>
      )}
    </>
  );
}
