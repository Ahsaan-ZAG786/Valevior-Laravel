import { NextResponse } from "next/server";
import { guard, safely, fail } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { IMAGE_MAX, VIDEO_MAX, imageUrl, sniff, storeUpload } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => {
    const files = (await req.formData()).getAll("files").filter((f): f is File => typeof f !== "string");
    if (!files.length) return fail("Choose at least one file.", 422);
    if (files.length > 10) return fail("Upload up to 10 files at a time.", 422);
    const results = [];
    for (const f of files) {
      const name = f.name.slice(0, 120);
      if (f.size === 0) { results.push({ name, error: "The file is empty." }); continue; }
      if (f.size > VIDEO_MAX) { results.push({ name, error: "File is too large (images up to 8 MB, videos up to 50 MB)." }); continue; }
      const buf = Buffer.from(await f.arrayBuffer());
      const type = sniff(buf);
      if (!type) { results.push({ name, error: "Unsupported file. Use JPG, PNG, WebP, GIF, MP4 or WebM." }); continue; }
      if (type.kind === "image" && buf.length > IMAGE_MAX) { results.push({ name, error: "Image is larger than 8 MB." }); continue; }
      try {
        const s = await storeUpload(buf, type);
        const m = await db.media.create({ data: { kind: s.kind, provider: s.provider, publicId: s.publicId, url: s.url, mimeType: s.mimeType, bytes: s.bytes, width: s.width, height: s.height } });
        results.push({ name, id: m.id, kind: s.kind, url: imageUrl(m, 400) });
      } catch (e) {
        console.error("[upload] failed:", e);
        results.push({ name, error: type.kind === "image" ? "That image couldn't be processed. It may be corrupt." : "Upload failed. Check storage settings." });
      }
    }
    return NextResponse.json({ results });
  });
}
