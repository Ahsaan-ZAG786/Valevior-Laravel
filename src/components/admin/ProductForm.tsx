"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { CollectionLite, ProductForm as PF, ProductStatusT } from "@/lib/products/types";
import { slugify } from "@/lib/slug";
import { api, ApiError } from "./api";
import ImageManager from "./ImageManager";
import { Modal } from "./Modal";
import RichText from "./RichText";
import { useToast } from "./Toast";
import VariantsEditor from "./VariantsEditor";

const SECTIONS = [["general", "General"], ["media", "Media"], ["pricing", "Pricing"], ["variants", "Variants"], ["inventory", "Inventory"], ["shipping", "Shipping"], ["seo", "SEO"], ["status", "Status"]];
const numOrNull = (s: string) => (s.trim() === "" ? null : Number(s));
const stripTags = (h: string) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

export default function ProductForm({ initial, collections, isNew }: { initial: PF; collections: CollectionLite[]; isNew: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState<PF>(initial);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState<"" | "save" | "draft">("");
  const [err, setErr] = useState<{ message: string; fields?: { path: string; message: string }[] } | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [handleTouched, setHandleTouched] = useState(!isNew);
  const [tag, setTag] = useState("");
  const top = useRef<HTMLDivElement>(null);

  const set = (patch: Partial<PF>) => { setF((x) => ({ ...x, ...patch })); setDirty(true); };
  const v0 = f.variants[0];
  const setV0 = (patch: Partial<PF["variants"][number]>) => set({ variants: f.variants.map((v, i) => (i === 0 ? { ...v, ...patch } : v)) });
  const hasOptions = f.options.some((o) => o.name.trim() && o.values.length);

  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const price = parseFloat(v0?.price ?? ""), cost = parseFloat(v0?.cost ?? "");
  const profit = isFinite(price) && isFinite(cost) ? price - cost : null;
  const margin = profit !== null && price > 0 ? (profit / price) * 100 : null;

  const seoTitle = f.seoTitle || f.title || "Product title";
  const seoDesc = f.seoDescription || stripTags(f.descriptionHtml).slice(0, 160) || "Product description appears here.";
  const handle = f.handle || slugify(f.title);

  async function save(kind: "save" | "draft") {
    setErr(null);
    if (!f.title.trim()) { setErr({ message: "Enter a product title." }); top.current?.scrollIntoView({ behavior: "smooth" }); return; }
    setSaving(kind);
    const body = {
      ...f, status: kind === "draft" ? "DRAFT" : f.status, handle: handle,
      options: f.options.filter((o) => o.name.trim() && o.values.length),
      variants: f.variants.map((v) => ({ ...v, stock: Number(v.stock) || 0, compareAt: v.compareAt || "", cost: v.cost || "" })),
      media: f.media.map((m) => ({ mediaId: m.mediaId, alt: m.alt })),
    };
    try {
      if (isNew) {
        const r = await api<{ id: string }>("/api/admin/products", "POST", body);
        setDirty(false);
        toast(kind === "draft" ? "Draft saved." : "Product created.");
        router.replace(`/admin/products/${r.id}`);
      } else {
        await api(`/api/admin/products/${f.id}`, "PATCH", body);
        setF(await api<PF>(`/api/admin/products/${f.id}`));
        setDirty(false);
        toast(kind === "draft" ? "Saved as draft." : "Changes saved.");
        router.refresh();
      }
    } catch (e) {
      const a = e as ApiError;
      setErr({ message: a.message, fields: a.fields });
      toast(a.message, "err");
      top.current?.scrollIntoView({ behavior: "smooth" });
    } finally { setSaving(""); }
  }

  async function del() {
    try { await api(`/api/admin/products/${f.id}`, "DELETE"); setDirty(false); toast("Product deleted."); router.push("/admin/products"); router.refresh(); }
    catch (e) { toast((e as Error).message, "err"); setConfirmDel(false); }
  }
  const cancel = () => { if (!dirty || window.confirm("Discard your unsaved changes?")) { setDirty(false); router.push("/admin/products"); } };
  const addTag = (raw: string) => { const t = raw.split(",").map((s) => s.trim().toLowerCase()).filter((s) => s && !f.tags.includes(s)); if (t.length) set({ tags: [...f.tags, ...t] }); setTag(""); };
  const statusOpts = useMemo(() => [["ACTIVE", "Active", "Visible on the storefront."], ["DRAFT", "Draft", "Hidden from the storefront."], ["ARCHIVED", "Archived", "Hidden and kept for your records."]] as const, []);

  return (
    <form onSubmit={(e) => { e.preventDefault(); save("save"); }} className="pform">
      <div ref={top} />
      <div className="row between wrap bar">
        <div><Link href="/admin/products" className="mu">← Products</Link><h1 className="page-title" style={{ margin: 0 }}>{isNew ? "Add product" : f.title || "Edit product"}</h1></div>
        <div className="row gap wrap">
          {!isNew && <button type="button" className="btn" onClick={() => setConfirmDel(true)}>Delete</button>}
          <button type="button" className="btn" onClick={cancel}>Cancel</button>
          <button type="button" className="btn" disabled={!!saving} onClick={() => save("draft")}>{saving === "draft" ? "Saving…" : "Save as draft"}</button>
          <button className="btn primary" disabled={!!saving}>{saving === "save" ? "Saving…" : isNew ? "Save product" : "Save changes"}</button>
        </div>
      </div>
      <nav className="anchors" aria-label="Sections">{SECTIONS.map(([id, l]) => <a key={id} href={`#sec-${id}`}>{l}</a>)}</nav>
      {err && <div className="card alert" role="alert"><b>{err.message}</b>{err.fields && err.fields.length > 1 && <ul>{err.fields.map((x, i) => <li key={i}>{x.message}</li>)}</ul>}</div>}
      {dirty && <p className="mu"><small>You have unsaved changes.</small></p>}

      <section className="card" id="sec-general"><h2>General information</h2>
        <div className="stack">
          <label>Title<input value={f.title} maxLength={200} required onChange={(e) => { set({ title: e.target.value, ...(handleTouched ? {} : { handle: slugify(e.target.value) }) }); }} /></label>
          <div><span className="lbl">Description</span><RichText label="Description" value={f.descriptionHtml} onChange={(h) => set({ descriptionHtml: h })} /></div>
          <div className="two-col">
            <label>Product type<input value={f.productType} maxLength={100} placeholder="e.g. Heated airer" onChange={(e) => set({ productType: e.target.value })} /></label>
            <label>Vendor / brand<input value={f.vendor} maxLength={100} onChange={(e) => set({ vendor: e.target.value })} /></label>
          </div>
          <div><span className="lbl">Collections (categories)</span>
            {collections.length === 0 ? <p className="mu">No collections yet. Run <code>npm run db:seed</code> to create the ten VALEVOIR collections.</p> :
              <div className="checks">{collections.map((c) => (
                <label key={c.id} className="check"><input type="checkbox" checked={f.collectionIds.includes(c.id)} onChange={(e) => set({ collectionIds: e.target.checked ? [...f.collectionIds, c.id] : f.collectionIds.filter((x) => x !== c.id) })} />{c.title}</label>
              ))}</div>}
          </div>
          <div><span className="lbl">Tags</span>
            <div className="chips">
              {f.tags.map((t) => <span key={t} className="chip">{t}<button type="button" aria-label={`Remove tag ${t}`} onClick={() => set({ tags: f.tags.filter((x) => x !== t) })}>×</button></span>)}
              <input value={tag} aria-label="Add tag" placeholder="Add tag, press Enter" onChange={(e) => setTag(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(tag); } }} onBlur={() => tag && addTag(tag)} />
            </div>
          </div>
        </div>
      </section>

      <section className="card" id="sec-media"><h2>Media</h2><ImageManager media={f.media} onChange={(media) => set({ media, variants: f.variants.map((v) => (v.imageMediaId && !media.some((m) => m.mediaId === v.imageMediaId) ? { ...v, imageMediaId: null } : v)) })} /></section>

      <section className="card" id="sec-pricing"><h2>Pricing</h2>
        {hasOptions ? <p className="mu">This product has variants, so each variant has its own price. Set them in the Variants table below.</p> : (
          <div className="stack">
            <div className="three-col">
              <label>Selling price (£)<input inputMode="decimal" value={v0?.price ?? ""} required placeholder="0.00" onChange={(e) => setV0({ price: e.target.value })} /></label>
              <label>Compare-at price (£)<input inputMode="decimal" value={v0?.compareAt ?? ""} placeholder="0.00" onChange={(e) => setV0({ compareAt: e.target.value })} /></label>
              <label>Cost per item (£)<input inputMode="decimal" value={v0?.cost ?? ""} placeholder="0.00" onChange={(e) => setV0({ cost: e.target.value })} /></label>
            </div>
            <p className="mu" aria-live="polite">Profit: <b>{profit === null ? "—" : `£${profit.toFixed(2)}`}</b> · Margin: <b>{margin === null ? "—" : `${margin.toFixed(1)}%`}</b></p>
          </div>
        )}
      </section>

      <section className="card" id="sec-variants"><h2>Variants</h2><VariantsEditor f={f} set={set} /></section>

      <section className="card" id="sec-inventory"><h2>Inventory</h2>
        <div className="stack">
          {!hasOptions && (
            <div className="two-col">
              <label>SKU<input value={v0?.sku ?? ""} maxLength={64} onChange={(e) => setV0({ sku: e.target.value })} /></label>
              <label>Barcode (ISBN, UPC, GTIN)<input value={v0?.barcode ?? ""} maxLength={64} onChange={(e) => setV0({ barcode: e.target.value })} /></label>
            </div>
          )}
          <label className="check"><input type="checkbox" checked={f.trackStock} onChange={(e) => set({ trackStock: e.target.checked })} />Track inventory</label>
          {f.trackStock && (
            <div className="two-col">
              {!hasOptions && <label>Available quantity<input type="number" min={0} value={v0?.stock ?? 0} onChange={(e) => setV0({ stock: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} /></label>}
              <label>Low-stock threshold<input type="number" min={0} value={f.lowStockAt} onChange={(e) => set({ lowStockAt: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} /></label>
            </div>
          )}
          <label className="check"><input type="checkbox" checked={f.allowBackorder} onChange={(e) => set({ allowBackorder: e.target.checked })} />Allow purchase when out of stock</label>
          {hasOptions && <p className="mu"><small>These settings apply to all variants. SKU and stock are set per variant above.</small></p>}
        </div>
      </section>

      <section className="card" id="sec-shipping"><h2>Shipping</h2>
        <div className="stack">
          <label className="check"><input type="checkbox" checked={f.physical} onChange={(e) => set({ physical: e.target.checked })} />This is a physical product</label>
          {f.physical && (<>
            <div className="two-col">
              <label>Weight<input type="number" min={0} step="any" value={f.weight ?? ""} onChange={(e) => set({ weight: numOrNull(e.target.value) })} /></label>
              <label>Weight unit<select value={f.weightUnit} onChange={(e) => set({ weightUnit: e.target.value as PF["weightUnit"] })}><option>g</option><option>kg</option><option>oz</option><option>lb</option></select></label>
            </div>
            <div className="four-col">
              {(["l", "w", "h"] as const).map((k) => <label key={k}>{{ l: "Length", w: "Width", h: "Height" }[k]}<input type="number" min={0} step="any" value={f.dims[k] ?? ""} onChange={(e) => set({ dims: { ...f.dims, [k]: numOrNull(e.target.value) } })} /></label>)}
              <label>Unit<select value={f.dims.unit} onChange={(e) => set({ dims: { ...f.dims, unit: e.target.value as PF["dims"]["unit"] } })}><option>mm</option><option>cm</option><option>in</option></select></label>
            </div>
          </>)}
        </div>
      </section>

      <section className="card" id="sec-seo"><h2>Search engine listing</h2>
        <div className="serp" aria-label="Search result preview"><div className="serp-t">{seoTitle.slice(0, 70)}</div><div className="serp-u">valevoir.example/products/{handle}</div><div className="serp-d">{seoDesc.slice(0, 160)}</div></div>
        <div className="stack">
          <label>Page title <small className="mu">{f.seoTitle.length}/70</small><input value={f.seoTitle} maxLength={70} onChange={(e) => set({ seoTitle: e.target.value })} /></label>
          <label>Meta description <small className="mu">{f.seoDescription.length}/160 recommended</small><textarea rows={3} value={f.seoDescription} maxLength={320} onChange={(e) => set({ seoDescription: e.target.value })} /></label>
          <label>URL handle<input value={f.handle} maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Lowercase letters, numbers and hyphens" onChange={(e) => { setHandleTouched(true); set({ handle: e.target.value.toLowerCase() }); }} /></label>
        </div>
      </section>

      <section className="card" id="sec-status"><h2>Product status</h2>
        <div className="status-opts">{statusOpts.map(([v, l, d]) => (
          <label key={v} className={"opt-card" + (f.status === v ? " on" : "")}><input type="radio" name="status" checked={f.status === v} onChange={() => set({ status: v as ProductStatusT })} /><b>{l}</b><span className="mu">{d}</span></label>
        ))}</div>
      </section>

      <Modal open={confirmDel} title="Delete this product?" onClose={() => setConfirmDel(false)}
        footer={<><button type="button" className="btn" onClick={() => setConfirmDel(false)}>Keep product</button><button type="button" className="btn danger" onClick={del}>Delete product</button></>}>
        <p>“{f.title}”, its variants and its uploaded images will be permanently deleted. Past orders keep their own record of the item.</p>
      </Modal>
    </form>
  );
}
