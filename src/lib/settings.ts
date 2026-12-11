import "server-only";
import { z } from "zod";
import { db } from "./db";

// Every figure here is editable in Admin > Settings. Nothing about tax or delivery is hard-coded in the checkout.
export const SETTING_SCHEMAS = {
  store: z.object({
    name: z.string().trim().min(1, "Enter your store name").max(100),
    email: z.union([z.literal(""), z.string().trim().email("Enter a valid email address")]),
    phone: z.string().trim().max(40),
    addressLines: z.array(z.string().trim().min(1).max(100)).max(6),
    taxNumber: z.string().trim().max(40), // printed on invoices if you fill it in (e.g. your VAT number)
  }),
  delivery: z.object({
    label: z.string().trim().min(1).max(60),
    flatPence: z.number().int().min(0).max(100_000),
    freeOverPence: z.number().int().min(0).max(10_000_000).nullable(), // null = never free
  }),
  tax: z.object({
    enabled: z.boolean(),
    label: z.string().trim().min(1).max(20),
    ratePercent: z.number().min(0).max(100),
    pricesIncludeTax: z.boolean(),
  }),
  payment: z.object({ instructions: z.string().trim().max(1000) }),
} as const;
export type SettingKey = keyof typeof SETTING_SCHEMAS;
export type Settings = { [K in SettingKey]: z.infer<(typeof SETTING_SCHEMAS)[K]> };

export const SETTING_DEFAULTS: Settings = {
  store: { name: "VALEVOIR", email: "", phone: "", addressLines: [], taxNumber: "" },
  delivery: { label: "UK delivery", flatPence: 495, freeOverPence: 7500 },
  tax: { enabled: false, label: "VAT", ratePercent: 0, pricesIncludeTax: true },
  payment: { instructions: "Payment is not taken on this website yet. The shop will contact you with payment instructions." },
};
export const isSettingKey = (k: string): k is SettingKey => k in SETTING_SCHEMAS;

export async function getSetting<K extends SettingKey>(key: K): Promise<Settings[K]> {
  const row = await db.storeSetting.findUnique({ where: { key } });
  const parsed = row ? SETTING_SCHEMAS[key].safeParse({ ...SETTING_DEFAULTS[key], ...(row.value as object) }) : null;
  return (parsed?.success ? parsed.data : SETTING_DEFAULTS[key]) as Settings[K];
}
export async function setSetting<K extends SettingKey>(key: K, value: unknown): Promise<Settings[K]> {
  const v = SETTING_SCHEMAS[key].parse(value) as Settings[K];
  await db.storeSetting.upsert({ where: { key }, update: { value: v as object }, create: { key, value: v as object } });
  return v;
}

/** Delivery and tax for a basket subtotal. Used by the checkout and shown to the shopper. */
export function totals(subtotal: number, d: Settings["delivery"], t: Settings["tax"]) {
  const delivery = d.freeOverPence !== null && subtotal >= d.freeOverPence ? 0 : d.flatPence;
  const base = subtotal + delivery;
  const rate = t.enabled ? t.ratePercent : 0;
  const tax = rate > 0 ? Math.round(t.pricesIncludeTax ? (base * rate) / (100 + rate) : (base * rate) / 100) : 0;
  return { delivery, tax, total: base + (rate > 0 && !t.pricesIncludeTax ? tax : 0) };
}
