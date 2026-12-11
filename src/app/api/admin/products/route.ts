import { NextResponse } from "next/server";
import { guard, safely } from "@/lib/apiAuth";
import { listProducts, saveProduct } from "@/lib/products/service";
import { ProductIn } from "@/lib/products/schema";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => {
    const u = new URL(req.url).searchParams;
    return NextResponse.json(await listProducts({ q: u.get("q") ?? "", status: u.get("status") ?? "", collection: u.get("collection") ?? "", stock: u.get("stock") ?? "", sort: u.get("sort") ?? "", page: Number(u.get("page")) || 1 }));
  });
}

export async function POST(req: Request) {
  const g = await guard(req); if (g.res) return g.res;
  return safely(async () => NextResponse.json(await saveProduct(null, ProductIn.parse(await req.json())), { status: 201 }));
}
