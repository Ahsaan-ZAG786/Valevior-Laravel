import { NextResponse } from "next/server";
import { fail, guard, safely } from "@/lib/apiAuth";
import { getSetting, isSettingKey, setSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";
export async function GET(req: Request, ctx: { params: Promise<{ key: string }> }) {
  const params = await ctx.params;
  const g = await guard(req); if (g.res) return g.res;
  if (!isSettingKey(params.key)) return fail("Unknown setting.", 404);
  return safely(async () => NextResponse.json(await getSetting(params.key as never)));
}
export async function PUT(req: Request, ctx: { params: Promise<{ key: string }> }) {
  const params = await ctx.params;
  const g = await guard(req, ["OWNER", "ADMIN"]); if (g.res) return g.res;
  if (!isSettingKey(params.key)) return fail("Unknown setting.", 404);
  return safely(async () => NextResponse.json(await setSetting(params.key as never, await req.json())));
}
