"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { dateTime } from "@/lib/format";
import { api } from "./api";
import { Modal } from "./Modal";
import { useToast } from "./Toast";

type Row = { id: string; productId: string; product: string; status: string; variant: string; sku: string; stock: number; lowStockAt: number; trackStock: boolean; state: "in" | "low" | "out" | "untracked" };
type Move = { id: string; at: string; delta: number; reason: string; note: string; order: string | null };
const STATE: Record<string, string> = { in: "In stock", low: "Low stock", out: "Out of stock", untracked: "Not tracked" };
const REASON: Record<string, string> = { MANUAL_ADJUSTMENT: "Manual adjustment", ORDER_PLACED: "Order placed", ORDER_CANCELLED: "Order cancelled", ORDER_REFUNDED: "Order refunded", RESTOCK: "Restock", IMPORT: "Import" };

export default function InventoryTable({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const toast = useToast();
  const [adj, setAdj] = useState<Row | null>(null);
  const [mode, setMode] = useState<"set" | "add">("add");
  const [qty, setQty] = useState("0");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [hist, setHist] = useState<{ row: Row; moves: Move[] | null } | null>(null);

  async function save() {
    if (!adj) return; setBusy(true);
    try { const r = await api<{ stock: number; delta: number }>("/api/admin/inventory/adjust", "POST", { variantId: adj.id, mode, quantity: Number(qty), note }); toast(r.delta === 0 ? "No change." : `Stock is now ${r.stock}.`); setAdj(null); router.refresh(); }
    catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  }
  async function showHistory(row: Row) {
    setHist({ row, moves: null });
    try { setHist({ row, moves: await api<Move[]>(`/api/admin/inventory/history?variantId=${row.id}`) }); } catch (e) { toast((e as Error).message, "err"); setHist(null); }
  }
  const name = (r: Row) => r.product + (r.variant ? ` – ${r.variant}` : "");

  return (
    <>
      <div className="card tcard"><table className="tbl ptable">
        <thead><tr><th>Product</th><th>SKU</th><th>Status</th><th className="r">Stock</th><th className="r">Alert at</th><th>State</th><th className="r">Actions</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}>
            <td><Link href={`/admin/products/${r.productId}`}><b>{r.product}</b></Link>{r.variant && <><br /><small className="mu">{r.variant}</small></>}</td>
            <td>{r.sku || "—"}</td><td><span className={"pill st-" + r.status.toLowerCase()}>{r.status.toLowerCase()}</span></td>
            <td className="r"><b>{r.trackStock ? r.stock : "—"}</b></td><td className="r">{r.trackStock ? r.lowStockAt : "—"}</td>
            <td><span className={"stock " + r.state}>{STATE[r.state]}</span></td>
            <td className="r nowrap"><button className="btn sm" disabled={!r.trackStock} onClick={() => { setAdj(r); setMode("add"); setQty("0"); setNote(""); }}>Adjust</button> <button className="btn sm" onClick={() => showHistory(r)}>History</button></td>
          </tr>))}</tbody>
      </table></div>

      <Modal open={!!adj} title={adj ? `Adjust stock: ${name(adj)}` : ""} onClose={() => setAdj(null)}
        footer={<><button className="btn" onClick={() => setAdj(null)}>Cancel</button><button className="btn primary" disabled={busy || !/^-?\d+$/.test(qty)} onClick={save}>{busy ? "Saving…" : "Save"}</button></>}>
        <div className="stack">
          <p className="mu">Current stock: <b>{adj?.stock}</b></p>
          <label>Change<select value={mode} onChange={(e) => setMode(e.target.value as "set" | "add")}><option value="add">Add or subtract…</option><option value="set">Set quantity to…</option></select></label>
          <label>Quantity<input value={qty} inputMode="numeric" onChange={(e) => setQty(e.target.value)} /></label>
          <label>Reason (optional)<input value={note} maxLength={200} placeholder="e.g. Delivery from supplier" onChange={(e) => setNote(e.target.value)} /></label>
        </div>
      </Modal>
      <Modal open={!!hist} title={hist ? `Stock history: ${name(hist.row)}` : ""} onClose={() => setHist(null)} footer={<button className="btn" onClick={() => setHist(null)}>Close</button>}>
        {!hist?.moves ? <div className="skel" style={{ height: 80 }} /> : hist.moves.length === 0 ? <p className="mu">No stock changes recorded yet.</p> : (
          <ul className="hist">{hist.moves.map((m) => <li key={m.id}><b className={m.delta < 0 ? "neg" : "pos"}>{m.delta > 0 ? `+${m.delta}` : m.delta}</b> <span>{REASON[m.reason] ?? m.reason}{m.order ? ` ${m.order}` : ""}{m.note && m.reason === "MANUAL_ADJUSTMENT" ? `: ${m.note}` : ""}</span><small className="mu">{dateTime(new Date(m.at))}</small></li>)}</ul>
        )}
      </Modal>
    </>
  );
}
