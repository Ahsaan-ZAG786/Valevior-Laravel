"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CAN_CANCEL, CAN_REFUND, NEXT_STATUS, STATUS_LABEL, TERMINAL } from "@/lib/orders/ref";
import { api } from "./api";
import { Modal } from "./Modal";
import { useToast } from "./Toast";

type O = { id: string; status: string; paymentStatus: string; fulfilment: string; carrier: string; trackingNumber: string };

export default function OrderActions({ o, canMoney }: { o: O; canMoney: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [carrier, setCarrier] = useState(o.carrier);
  const [tracking, setTracking] = useState(o.trackingNumber);
  const [modal, setModal] = useState<null | "cancel" | "refund">(null);
  const [restock, setRestock] = useState(false);
  const next = NEXT_STATUS[o.status] ?? [];
  const [to, setTo] = useState(next[0] ?? "");
  const closed = TERMINAL.includes(o.status);

  async function run(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    try { await api(`/api/admin/orders/${o.id}/actions`, "POST", body); toast(ok); setModal(null); if (body.action === "add_note") setNote(""); router.refresh(); }
    catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  }

  return (
    <div className="card stack" aria-label="Order actions">
      <h2>Actions</h2>
      {!closed && next.length > 0 && (
        <div className="row gap"><select value={to} onChange={(e) => setTo(e.target.value)} aria-label="New status">{next.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
          <button className="btn" disabled={busy} onClick={() => run({ action: "set_status", status: to }, "Status updated.")}>Update status</button></div>
      )}
      {!closed && (
        <div className="row gap wrap">
          {o.paymentStatus === "PAID"
            ? canMoney && <button className="btn" disabled={busy} onClick={() => run({ action: "mark_unpaid" }, "Marked as unpaid.")}>Mark as unpaid</button>
            : <button className="btn" disabled={busy} onClick={() => run({ action: "mark_paid" }, "Marked as paid.")}>Mark as paid</button>}
          {o.fulfilment === "FULFILLED"
            ? <button className="btn" disabled={busy} onClick={() => run({ action: "mark_unfulfilled" }, "Marked as unfulfilled.")}>Mark as unfulfilled</button>
            : <button className="btn" disabled={busy} onClick={() => run({ action: "mark_fulfilled" }, "Marked as fulfilled.")}>Mark as fulfilled</button>}
        </div>
      )}
      {!closed && (
        <div className="row gap wrap">
          {CAN_CANCEL.includes(o.status) && <button className="btn danger" disabled={busy} onClick={() => setModal("cancel")}>Cancel order</button>}
          {canMoney && CAN_REFUND.includes(o.status) && o.paymentStatus === "PAID" && <button className="btn danger" disabled={busy} onClick={() => setModal("refund")}>Mark as refunded</button>}
        </div>
      )}
      {closed && <p className="mu">This order is {STATUS_LABEL[o.status].toLowerCase()}. You can still add notes.</p>}
      {!closed && (
        <div className="stack"><span className="lbl">Tracking</span>
          <div className="two-col"><input value={carrier} maxLength={40} placeholder="Carrier" aria-label="Carrier" onChange={(e) => setCarrier(e.target.value)} /><input value={tracking} maxLength={60} placeholder="Tracking number" aria-label="Tracking number" onChange={(e) => setTracking(e.target.value)} /></div>
          <button className="btn" disabled={busy} onClick={() => run({ action: "set_tracking", carrier, trackingNumber: tracking }, "Tracking saved.")}>Save tracking</button></div>
      )}
      <div className="stack"><label className="lbl" htmlFor="note">Internal note <small className="mu">(not shown to the customer)</small></label>
        <textarea id="note" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="btn" disabled={busy || !note.trim()} onClick={() => run({ action: "add_note", note }, "Note added.")}>Add note</button></div>

      <Modal open={modal === "cancel"} title="Cancel this order?" onClose={() => setModal(null)}
        footer={<><button className="btn" onClick={() => setModal(null)}>Keep order</button><button className="btn danger" disabled={busy} onClick={() => run({ action: "cancel" }, "Order cancelled.")}>Cancel order</button></>}>
        <p>The items are returned to stock. {o.paymentStatus === "PAID" && "This order is marked as paid: remember to refund the customer with your payment provider."}</p>
      </Modal>
      <Modal open={modal === "refund"} title="Mark this order as refunded?" onClose={() => setModal(null)}
        footer={<><button className="btn" onClick={() => setModal(null)}>Cancel</button><button className="btn danger" disabled={busy} onClick={() => run({ action: "refund", restock }, "Order marked as refunded.")}>Mark as refunded</button></>}>
        <p>This only records the refund. Send the money back through your payment provider.</p>
        <label className="check"><input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} />Return the items to stock</label>
      </Modal>
    </div>
  );
}
