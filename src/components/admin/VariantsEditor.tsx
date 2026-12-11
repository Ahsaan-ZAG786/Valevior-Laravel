"use client";
import { useState } from "react";
import type { ProductForm } from "@/lib/products/types";
import { MAX_VARIANTS, regenerate } from "@/lib/products/variants";

const SUGGEST = ["Colour", "Size", "Model", "Capacity", "Wattage"];

function Chips({ values, onChange, label }: { values: string[]; onChange: (v: string[]) => void; label: string }) {
  const [text, setText] = useState("");
  const add = (raw: string) => {
    const parts = raw.split(",").map((s) => s.trim()).filter(Boolean).filter((s) => !values.some((v) => v.toLowerCase() === s.toLowerCase()));
    if (parts.length) onChange([...values, ...parts]);
    setText("");
  };
  return (
    <div className="chips">
      {values.map((v) => <span key={v} className="chip">{v}<button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))}>×</button></span>)}
      <input value={text} aria-label={label} placeholder={values.length ? "Add value" : "Type a value, press Enter"} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(text); } else if (e.key === "Backspace" && !text && values.length) onChange(values.slice(0, -1)); }}
        onBlur={() => text && add(text)} />
    </div>
  );
}

export default function VariantsEditor({ f, set }: { f: ProductForm; set: (patch: Partial<ProductForm>) => void }) {
  const [msg, setMsg] = useState("");
  const setOptions = (options: ProductForm["options"]) => {
    const r = regenerate(f, options);
    if (r.tooMany) { setMsg(`That would create more than ${MAX_VARIANTS} variants. Remove some values.`); return; }
    setMsg("");
    set({ options, variants: r.variants });
  };
  const setV = (i: number, patch: Partial<ProductForm["variants"][number]>) => set({ variants: f.variants.map((v, k) => (k === i ? { ...v, ...patch } : v)) });
  const hasOptions = f.options.some((o) => o.name.trim() && o.values.length);

  return (
    <div>
      {f.options.length === 0 && <p className="mu">This product has a single version. Add options such as Colour, Model or Wattage to sell several versions with their own price, SKU and stock.</p>}
      {f.options.map((o, i) => (
        <div key={i} className="opt">
          <label>Option name
            <input list="opt-names" value={o.name} maxLength={40} onChange={(e) => setOptions(f.options.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} />
          </label>
          <div><span className="lbl">Values</span>
            <Chips label={`Values for ${o.name || "option"}`} values={o.values} onChange={(values) => setOptions(f.options.map((x, k) => (k === i ? { ...x, values } : x)))} />
          </div>
          <button type="button" className="btn" onClick={() => setOptions(f.options.filter((_, k) => k !== i))}>Remove option</button>
        </div>
      ))}
      <datalist id="opt-names">{SUGGEST.map((s) => <option key={s} value={s} />)}</datalist>
      <button type="button" className="btn" disabled={f.options.length >= 3} onClick={() => setOptions([...f.options, { name: "", values: [] }])}>+ Add option</button>
      {msg && <p className="alert" role="alert">{msg}</p>}

      {hasOptions && (
        <div className="vtable-wrap">
          <table className="tbl vtable">
            <thead><tr><th>On</th><th>Variant</th><th>Price (£)</th><th>Compare-at (£)</th><th>SKU</th><th>Stock</th><th>Image</th><th><span className="sr">Remove</span></th></tr></thead>
            <tbody>
              {f.variants.map((v, i) => (
                <tr key={v.id ?? v.title} className={v.enabled ? "" : "off"}>
                  <td><input type="checkbox" checked={v.enabled} aria-label={`Enable ${v.title}`} onChange={(e) => setV(i, { enabled: e.target.checked })} /></td>
                  <td>{v.title}</td>
                  <td><input className="sm" inputMode="decimal" value={v.price} aria-label={`Price for ${v.title}`} onChange={(e) => setV(i, { price: e.target.value })} /></td>
                  <td><input className="sm" inputMode="decimal" value={v.compareAt} aria-label={`Compare-at price for ${v.title}`} onChange={(e) => setV(i, { compareAt: e.target.value })} /></td>
                  <td><input className="md" value={v.sku} maxLength={64} aria-label={`SKU for ${v.title}`} onChange={(e) => setV(i, { sku: e.target.value })} /></td>
                  <td><input className="xs" type="number" min={0} value={v.stock} aria-label={`Stock for ${v.title}`} onChange={(e) => setV(i, { stock: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} /></td>
                  <td>
                    <select value={v.imageMediaId ?? ""} aria-label={`Image for ${v.title}`} onChange={(e) => setV(i, { imageMediaId: e.target.value || null })}>
                      <option value="">None</option>
                      {f.media.filter((m) => m.kind === "image").map((m, k) => <option key={m.mediaId} value={m.mediaId}>Image {k + 1}</option>)}
                    </select>
                  </td>
                  <td><button type="button" className="btn" disabled={f.variants.length <= 1} aria-label={`Delete ${v.title}`} onClick={() => set({ variants: f.variants.filter((_, k) => k !== i) })}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mu"><small>{f.variants.length} variant{f.variants.length === 1 ? "" : "s"}. Untick “On” to hide a variant from the shop without deleting it.</small></p>
        </div>
      )}
    </div>
  );
}
