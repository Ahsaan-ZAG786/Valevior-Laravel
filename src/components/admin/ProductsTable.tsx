"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ProductRow } from "@/lib/products/types";
import { dateOnly } from "@/lib/format";
import { api } from "./api";
import { Modal } from "./Modal";
import { useToast } from "./Toast";

type Bulk = "publish" | "unpublish" | "archive" | "delete" | "set_stock";
const LABEL: Record<string, string> = { ACTIVE: "Active", DRAFT: "Draft", ARCHIVED: "Archived" };

export default function ProductsTable({ rows, canDelete }: { rows: ProductRow[]; canDelete: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<null | { kind: "delete" | "stock"; ids: string[]; title?: string }>(null);
  const [mode, setMode] = useState<"set" | "add">("set");
  const [qty, setQty] = useState("0");

  const all = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  async function run(action: Bulk, ids: string[], stock?: { mode: "set" | "add"; quantity: number }) {
    setBusy(true);
    try {
      const r = await api<{ affected: number; skipped: number }>("/api/admin/products/bulk", "POST", { ids, action, stock });
      const verb = { publish: "published", unpublish: "set to draft", archive: "archived", delete: "deleted", set_stock: "updated" }[action];
      toast(`${r.affected} product${r.affected === 1 ? "" : "s"} ${verb}.` + (r.skipped ? ` ${r.skipped} skipped (needs an enabled variant with a price).` : ""), r.affected ? "ok" : "err");
      setSel(new Set()); setModal(null); router.refresh();
    } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  }
  async function duplicate(id: string) {
    setBusy(true);
    try { const r = await api<{ id: string }>(`/api/admin/products/${id}/duplicate`, "POST"); toast("Duplicated as a draft."); router.push(`/admin/products/${r.id}`); }
    catch (e) { toast((e as Error).message, "err"); setBusy(false); }
  }

  return (
    <>
      {sel.size > 0 && (
        <div className="bulkbar card" role="region" aria-label="Bulk actions">
          <b>{sel.size} selected</b>
          <button className="btn" disabled={busy} onClick={() => run("publish", [...sel])}>Publish</button>
          <button className="btn" disabled={busy} onClick={() => run("unpublish", [...sel])}>Unpublish</button>
          <button className="btn" disabled={busy} onClick={() => run("archive", [...sel])}>Archive</button>
          <button className="btn" disabled={busy} onClick={() => setModal({ kind: "stock", ids: [...sel] })}>Update inventory</button>
          {canDelete && <button className="btn danger" disabled={busy} onClick={() => setModal({ kind: "delete", ids: [...sel] })}>Delete</button>}
          <button className="btn" onClick={() => setSel(new Set())}>Clear</button>
        </div>
      )}
      <div className="card tcard">
        <table className="tbl ptable">
          <thead><tr>
            <th><input type="checkbox" aria-label="Select all products on this page" checked={all} onChange={() => setSel(all ? new Set() : new Set(rows.map((r) => r.id)))} /></th>
            <th>Product</th><th>SKU</th><th>Status</th><th>Inventory</th><th>Category</th><th className="r">Price</th><th>Created</th><th className="r">Actions</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={sel.has(r.id) ? "sel" : ""}>
                <td><input type="checkbox" aria-label={`Select ${r.title}`} checked={sel.has(r.id)} onChange={() => toggle(r.id)} /></td>
                <td><Link href={`/admin/products/${r.id}`} className="pcell">
                  {r.thumb ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={r.thumb} alt={r.thumbAlt} width={44} height={44} loading="lazy" /> : <span className="noimg" aria-hidden>▢</span>}
                  <span><b>{r.title}</b><br /><small className="mu">/{r.handle}</small></span></Link></td>
                <td>{r.skuLabel}</td>
                <td><span className={"pill st-" + r.status.toLowerCase()}>{LABEL[r.status]}</span></td>
                <td><span className={"stock " + r.stockState}>{r.stockLabel}</span></td>
                <td>{r.collections.length ? <span title={r.collections.join(", ")}>{r.collections[0]}{r.collections.length > 1 ? ` +${r.collections.length - 1}` : ""}</span> : <span className="mu">None</span>}</td>
                <td className="r">{r.priceLabel}</td>
                <td className="nowrap">{dateOnly(new Date(r.createdAt))}</td>
                <td className="r nowrap">
                  <Link className="btn sm" href={`/admin/products/${r.id}`}>Edit</Link>{" "}
                  <button className="btn sm" disabled={busy} onClick={() => duplicate(r.id)}>Duplicate</button>{" "}
                  {canDelete && <button className="btn sm danger" disabled={busy} onClick={() => setModal({ kind: "delete", ids: [r.id], title: r.title })}>Delete</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={modal?.kind === "delete"} title={modal && modal.ids.length > 1 ? `Delete ${modal.ids.length} products?` : "Delete this product?"} onClose={() => setModal(null)}
        footer={<><button className="btn" onClick={() => setModal(null)}>Cancel</button><button className="btn danger" disabled={busy} onClick={() => modal && run("delete", modal.ids)}>{busy ? "Deleting…" : "Delete"}</button></>}>
        <p>{modal?.title ? `“${modal.title}”` : "The selected products"}, their variants and uploaded images will be permanently deleted. This can’t be undone.</p>
      </Modal>
      <Modal open={modal?.kind === "stock"} title={`Update inventory for ${modal?.ids.length ?? 0} product(s)`} onClose={() => setModal(null)}
        footer={<><button className="btn" onClick={() => setModal(null)}>Cancel</button><button className="btn primary" disabled={busy || !/^-?\d+$/.test(qty)} onClick={() => modal && run("set_stock", modal.ids, { mode, quantity: Number(qty) })}>{busy ? "Updating…" : "Apply"}</button></>}>
        <div className="stack">
          <label>Change<select value={mode} onChange={(e) => setMode(e.target.value as "set" | "add")}><option value="set">Set quantity to…</option><option value="add">Add or subtract…</option></select></label>
          <label>Quantity<input value={qty} inputMode="numeric" onChange={(e) => setQty(e.target.value)} /></label>
          <p className="mu"><small>Applies to every tracked variant of the selected products. Stock never goes below zero. Each change is saved in the inventory history.</small></p>
        </div>
      </Modal>
    </>
  );
}
