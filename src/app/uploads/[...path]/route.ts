import fs from "node:fs/promises";
import path from "node:path";
import { uploadDir } from "@/lib/storage";

// Serves files written by the local storage driver. For production use Cloudinary (STORAGE_DRIVER=cloudinary).
const TYPES: Record<string, string> = { ".webp": "image/webp", ".mp4": "video/mp4", ".webm": "video/webm" };

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const params = await ctx.params;
  const name = params.path.join(/*turbopackIgnore: true*/ "/");
  if (params.path.length !== 1 || !/^[a-f0-9]{24}(-\d+\.webp|\.mp4|\.webm)$/.test(name)) return new Response("Not found", { status: 404 }); // blocks path traversal
  try {
    const file = await fs.readFile(path.join(/*turbopackIgnore: true*/ uploadDir(), name));
    return new Response(new Uint8Array(file), { headers: { "Content-Type": TYPES[path.extname(name)], "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
  } catch { return new Response("Not found", { status: 404 }); }
}
