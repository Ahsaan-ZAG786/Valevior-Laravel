import { NextResponse } from "next/server";
import { guard, safely } from "@/lib/apiAuth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => NextResponse.json(await db.collection.findMany({ orderBy: [{ position: "asc" }, { title: "asc" }], select: { id: true, title: true, handle: true, status: true } })));
}
