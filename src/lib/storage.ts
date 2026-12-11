import "server-only";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

export const IMAGE_MAX = 8 * 1024 * 1024;   // 8 MB per image
export const VIDEO_MAX = 50 * 1024 * 1024;  // 50 MB per video
export const WIDTHS = [320, 640, 1024, 1600] as const;

export type Stored = { provider: "local" | "cloudinary"; publicId: string; url: string; width: number | null; height: number | null; bytes: number; mimeType: string; kind: "image" | "video" };
export type MediaRef = { provider: string; publicId: string | null; url: string; kind: string };

export const uploadDir = () => path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || ".data/uploads");
const driver = () => (process.env.STORAGE_DRIVER === "cloudinary" ? "cloudinary" : "local");

/** Identify a file by its first bytes. The browser-declared type is never trusted. */
export function sniff(b: Buffer): { kind: "image" | "video"; mime: string; ext: string } | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { kind: "image", mime: "image/jpeg", ext: "jpg" };
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { kind: "image", mime: "image/png", ext: "png" };
  if (b.subarray(0, 4).toString() === "GIF8") return { kind: "image", mime: "image/gif", ext: "gif" };
  if (b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") return { kind: "image", mime: "image/webp", ext: "webp" };
  if (b.subarray(4, 8).toString() === "ftyp") return { kind: "video", mime: "video/mp4", ext: "mp4" };
  if (b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return { kind: "video", mime: "video/webm", ext: "webm" };
  return null;
}

export async function storeUpload(buf: Buffer, t: { kind: "image" | "video"; mime: string; ext: string }): Promise<Stored> {
  return driver() === "cloudinary" ? cloudinaryUpload(buf, t) : localUpload(buf, t);
}

async function localUpload(buf: Buffer, t: { kind: "image" | "video"; mime: string; ext: string }): Promise<Stored> {
  const id = crypto.randomBytes(12).toString("hex");
  const dir = uploadDir();
  await fs.mkdir(dir, { recursive: true });
  if (t.kind === "video") {
    await fs.writeFile(path.join(/*turbopackIgnore: true*/ dir, `${id}.${t.ext}`), buf);
    return { provider: "local", publicId: `${id}.${t.ext}`, url: `/uploads/${id}.${t.ext}`, width: null, height: null, bytes: buf.length, mimeType: t.mime, kind: "video" };
  }
  const meta = await sharp(buf).metadata(); // throws if the file is not a decodable image
  const swap = (meta.orientation ?? 1) >= 5;
  const w = swap ? meta.height ?? 0 : meta.width ?? 0, h = swap ? meta.width ?? 0 : meta.height ?? 0;
  if (!w || !h) throw new Error("Unreadable image");
  for (const width of WIDTHS) {
    // Auto-orient, strip metadata (EXIF/GPS), convert to WebP; never enlarge small originals.
    await sharp(buf).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(/*turbopackIgnore: true*/ dir, `${id}-${width}.webp`));
  }
  const cap = Math.min(w, WIDTHS[WIDTHS.length - 1]);
  return { provider: "local", publicId: id, url: `/uploads/${id}-${WIDTHS[WIDTHS.length - 1]}.webp`, width: cap, height: Math.round((h / w) * cap), bytes: buf.length, mimeType: "image/webp", kind: "image" };
}

const cld = () => {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  if (!cloud || !key || !secret) throw new Error("Cloudinary is selected but CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET are not set.");
  return { cloud, key, secret };
};
const sign = (params: Record<string, string>, secret: string) =>
  crypto.createHash("sha1").update(Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&") + secret).digest("hex");

async function cloudinaryUpload(buf: Buffer, t: { kind: "image" | "video"; mime: string }): Promise<Stored> {
  const { cloud, key, secret } = cld();
  const params = { folder: "valevoir/products", timestamp: String(Math.floor(Date.now() / 1000)) };
  const form = new FormData();
  form.set("file", new Blob([new Uint8Array(buf)], { type: t.mime }));
  form.set("api_key", key); form.set("signature", sign(params, secret));
  for (const [k, v] of Object.entries(params)) form.set(k, v);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${t.kind}/upload`, { method: "POST", body: form });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j?.error?.message ?? "Cloudinary upload failed");
  return { provider: "cloudinary", publicId: j.public_id, url: j.secure_url, width: j.width ?? null, height: j.height ?? null, bytes: j.bytes ?? buf.length, mimeType: t.mime, kind: t.kind };
}

export async function deleteStored(m: MediaRef) {
  try {
    if (m.provider === "cloudinary" && m.publicId) {
      const { cloud, key, secret } = cld();
      const params = { public_id: m.publicId, timestamp: String(Math.floor(Date.now() / 1000)) };
      const body = new URLSearchParams({ ...params, api_key: key, signature: sign(params, secret) });
      await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${m.kind === "video" ? "video" : "image"}/destroy`, { method: "POST", body });
    } else if (m.publicId) {
      const dir = uploadDir();
      for (const f of await fs.readdir(/*turbopackIgnore: true*/ dir).catch(() => [] as string[])) {
        if (f === m.publicId || f.startsWith(`${m.publicId}-`)) await fs.unlink(path.join(/*turbopackIgnore: true*/ dir, f)).catch(() => {});
      }
    }
  } catch (e) { console.error("[storage] delete failed (file left behind):", e); }
}

/** Responsive URL for a media item at (about) the requested width. */
export function imageUrl(m: MediaRef, width: number) {
  if (m.kind === "video") return m.url;
  if (m.provider === "cloudinary") return m.url.replace("/upload/", `/upload/f_auto,q_auto,c_limit,w_${width}/`);
  const w = WIDTHS.find((x) => x >= width) ?? WIDTHS[WIDTHS.length - 1];
  return `/uploads/${m.publicId}-${w}.webp`;
}
export const srcset = (m: MediaRef) => (m.kind === "video" ? "" : WIDTHS.map((w) => `${imageUrl(m, w)} ${w}w`).join(", "));
