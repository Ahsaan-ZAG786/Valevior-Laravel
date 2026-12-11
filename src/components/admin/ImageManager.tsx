"use client";
import { useRef, useState } from "react";
import type { MediaItem } from "@/lib/products/types";
import { useToast } from "./Toast";

const MAX_IMG = 8 * 1024 * 1024, MAX_VID = 50 * 1024 * 1024;
type UploadResult = { name: string; id?: string; kind?: "image" | "video"; url?: string; error?: string };

export default function ImageManager({ media, onChange }: { media: MediaItem[]; onChange: (m: MediaItem[]) => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const fresh = useRef(new Set<string>()); // uploaded in this session but not saved yet
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);

  async function upload(files: FileList | File[]) {
    const list = Array.from(files);
    if (!list.length) return;
    const ok = list.filter((f) => {
      const vid = f.type.startsWith("video/");
      if (f.size > (vid ? MAX_VID : MAX_IMG)) { toast(`${f.name}: too large (images 8 MB, videos 50 MB).`, "err"); return false; }
      if (!/^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm))$/.test(f.type)) { toast(`${f.name}: unsupported type.`, "err"); return false; }
      return true;
    });
    if (!ok.length) return;
    setBusy(true);
    try {
      const added: MediaItem[] = [];
      for (let i = 0; i < ok.length; i += 10) { // the API accepts 10 files per request
        const fd = new FormData();
        ok.slice(i, i + 10).forEach((f) => fd.append("files", f));
        const r = await fetch("/api/admin/media", { method: "POST", body: fd });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { toast(j.error ?? "Upload failed.", "err"); continue; }
        for (const x of j.results as UploadResult[]) {
          if (x.error || !x.id) toast(`${x.name}: ${x.error}`, "err");
          else { fresh.current.add(x.id); added.push({ mediaId: x.id, url: x.url!, kind: x.kind!, alt: "" }); }
        }
      }
      if (added.length) { onChange([...media, ...added]); toast(`${added.length} file${added.length > 1 ? "s" : ""} uploaded.`); }
    } finally { setBusy(false); if (input.current) input.current.value = ""; }
  }

  const move = (from: number, to: number) => {
    if (to < 0 || to >= media.length || from === to) return;
    const m = [...media]; const [x] = m.splice(from, 1); m.splice(to, 0, x); onChange(m);
  };
  const remove = (i: number) => {
    const m = media[i];
    onChange(media.filter((_, k) => k !== i));
    // Files uploaded in this session and never saved are deleted now; saved files are deleted by the server when you save.
    if (fresh.current.has(m.mediaId)) { fresh.current.delete(m.mediaId); fetch(`/api/admin/media/${m.mediaId}`, { method: "DELETE" }).catch(() => {}); }
  };

  return (
    <div>
      <div className={"drop" + (busy ? " busy" : "")} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (drag === null) upload(e.dataTransfer.files); }}>
        <input ref={input} type="file" id="media-input" multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm" hidden onChange={(e) => e.target.files && upload(e.target.files)} />
        <button type="button" className="btn" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Uploading…" : "Upload images or video"}</button>
        <span className="mu"> or drop files here. JPG, PNG, WebP, GIF up to 8 MB; MP4, WebM up to 50 MB.</span>
      </div>
      {media.length === 0 ? <p className="empty-line mu">No media yet. The first image becomes the featured image.</p> : (
        <ul className="media-grid">
          {media.map((m, i) => (
            <li key={m.mediaId} className={"tile" + (drag === i ? " dragging" : "")} draggable
              onDragStart={() => setDrag(i)} onDragEnd={() => setDrag(null)} onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); e.stopPropagation(); if (drag !== null) move(drag, i); setDrag(null); }}>
              {i === 0 && <span className="feat">Featured</span>}
              {m.kind === "video" ? <video src={m.url} muted preload="metadata" /> : /* eslint-disable-next-line @next/next/no-img-element */ <img src={m.url} alt={m.alt || "Product image preview"} />}
              {m.kind === "image" && <input className="alt" placeholder="Alt text" aria-label={`Alt text for media ${i + 1}`} value={m.alt} maxLength={300} onChange={(e) => onChange(media.map((x, k) => (k === i ? { ...x, alt: e.target.value } : x)))} />}
              <div className="tile-btns">
                <button type="button" aria-label="Move earlier" disabled={i === 0} onClick={() => move(i, i - 1)}>◀</button>
                <button type="button" aria-label="Move later" disabled={i === media.length - 1} onClick={() => move(i, i + 1)}>▶</button>
                {i !== 0 && <button type="button" onClick={() => move(i, 0)}>Feature</button>}
                <button type="button" className="danger" aria-label="Remove" onClick={() => remove(i)}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
