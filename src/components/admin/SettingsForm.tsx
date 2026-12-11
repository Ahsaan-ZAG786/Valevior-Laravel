"use client";
import { useState } from "react";
import type { Settings } from "@/lib/settings";
import { api } from "./api";
import { useToast } from "./Toast";

const pounds = (p: number | null) => (p === null ? "" : (p / 100).toFixed(2));
const toPence = (s: string) => Math.round(parseFloat(s) * 100);

function Section({ title, hint, children, onSave, disabled }: { title: string; hint?: string; children: React.ReactNode; onSave: () => Promise<void>; disabled: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <section className="card"><h2>{title}</h2>{hint && <p className="mu">{hint}</p>}<div className="stack">{children}</div>
      <p><button className="btn primary" disabled={busy || disabled} onClick={async () => { setBusy(true); try { await onSave(); } finally { setBusy(false); } }}>{busy ? "Saving…" : "Save"}</button></p></section>
  );
}

export default function SettingsForm({ initial, canEdit }: { initial: Settings; canEdit: boolean }) {
  const toast = useToast();
  const [store, setStore] = useState({ ...initial.store, addressText: initial.store.addressLines.join("\n") });
  const [del, setDel] = useState({ label: initial.delivery.label, flat: pounds(initial.delivery.flatPence), freeOver: pounds(initial.delivery.freeOverPence), neverFree: initial.delivery.freeOverPence === null });
  const [tax, setTax] = useState({ ...initial.tax, rate: String(initial.tax.ratePercent) });
  const [pay, setPay] = useState(initial.payment.instructions);
  const save = (key: string, body: unknown, ok: string) => async () => { try { await api(`/api/admin/settings/${key}`, "PUT", body); toast(ok); } catch (e) { toast((e as Error).message, "err"); } };

  return (
    <div className="stack" style={{ maxWidth: 760 }}>
      {!canEdit && <p className="card alert" role="alert">Only an owner or admin can change settings. You can view them here.</p>}
      <Section title="Store details" hint="Shown on invoices." disabled={!canEdit}
        onSave={save("store", { name: store.name, email: store.email, phone: store.phone, addressLines: store.addressText.split("\n").map((s) => s.trim()).filter(Boolean), taxNumber: store.taxNumber }, "Store details saved.")}>
        <label>Store name<input value={store.name} maxLength={100} onChange={(e) => setStore({ ...store, name: e.target.value })} /></label>
        <div className="two-col"><label>Store email<input type="email" value={store.email} onChange={(e) => setStore({ ...store, email: e.target.value })} /></label><label>Phone<input value={store.phone} maxLength={40} onChange={(e) => setStore({ ...store, phone: e.target.value })} /></label></div>
        <label>Business address <small className="mu">(one line per row)</small><textarea rows={4} value={store.addressText} onChange={(e) => setStore({ ...store, addressText: e.target.value })} /></label>
        <label>Tax / company number <small className="mu">(printed on invoices if filled in)</small><input value={store.taxNumber} maxLength={40} onChange={(e) => setStore({ ...store, taxNumber: e.target.value })} /></label>
      </Section>
      <Section title="Delivery" hint="UK delivery charged on the storefront. Currency is GBP (£)." disabled={!canEdit}
        onSave={save("delivery", { label: del.label, flatPence: toPence(del.flat), freeOverPence: del.neverFree || del.freeOver === "" ? null : toPence(del.freeOver) }, "Delivery settings saved.")}>
        <label>Delivery label<input value={del.label} maxLength={60} onChange={(e) => setDel({ ...del, label: e.target.value })} /></label>
        <div className="two-col"><label>Delivery charge (£)<input inputMode="decimal" value={del.flat} onChange={(e) => setDel({ ...del, flat: e.target.value })} /></label>
          <label>Free delivery over (£)<input inputMode="decimal" value={del.freeOver} disabled={del.neverFree} onChange={(e) => setDel({ ...del, freeOver: e.target.value })} /></label></div>
        <label className="check"><input type="checkbox" checked={del.neverFree} onChange={(e) => setDel({ ...del, neverFree: e.target.checked })} />Never offer free delivery</label>
      </Section>
      <Section title="Tax" hint="Nothing is assumed. Tax is only calculated when you switch it on and enter your own rate. Check the right rate with your accountant." disabled={!canEdit}
        onSave={save("tax", { enabled: tax.enabled, label: tax.label, ratePercent: parseFloat(tax.rate) || 0, pricesIncludeTax: tax.pricesIncludeTax }, "Tax settings saved.")}>
        <label className="check"><input type="checkbox" checked={tax.enabled} onChange={(e) => setTax({ ...tax, enabled: e.target.checked })} />Calculate tax on orders</label>
        <div className="two-col"><label>Tax name<input value={tax.label} maxLength={20} onChange={(e) => setTax({ ...tax, label: e.target.value })} /></label><label>Rate (%)<input inputMode="decimal" value={tax.rate} onChange={(e) => setTax({ ...tax, rate: e.target.value })} /></label></div>
        <label className="check"><input type="checkbox" checked={tax.pricesIncludeTax} onChange={(e) => setTax({ ...tax, pricesIncludeTax: e.target.checked })} />Product prices already include tax</label>
      </Section>
      <Section title="Payment instructions" hint="Online card payments are not connected yet. Orders are saved as unpaid, and this text is shown to the customer after they order." disabled={!canEdit}
        onSave={save("payment", { instructions: pay }, "Payment instructions saved.")}>
        <label>Message shown after checkout<textarea rows={4} maxLength={1000} value={pay} onChange={(e) => setPay(e.target.value)} /></label>
      </Section>
    </div>
  );
}
