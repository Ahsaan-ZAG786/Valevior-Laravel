import { z } from "zod";

const money = z.string().trim().regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter an amount like 12.50");
const optMoney = z.union([z.literal(""), money]).nullish();
const optText = (max: number) => z.string().trim().max(max).nullish();
const num = z.number().finite().min(0).max(1_000_000).nullable();

export const VariantIn = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1, "Every variant needs a name").max(120),
  optionValues: z.record(z.string(), z.string().trim().max(60)).default({}),
  price: money,
  compareAt: optMoney,
  cost: optMoney,
  sku: optText(64),
  barcode: optText(64),
  stock: z.number().int("Stock must be a whole number").min(0, "Stock can't be negative").max(1_000_000),
  enabled: z.boolean().default(true),
  imageMediaId: z.string().nullish(),
});

export const ProductIn = z.object({
  title: z.string().trim().min(1, "Enter a product title").max(200),
  descriptionHtml: z.string().max(50_000).default(""),
  productType: optText(100),
  vendor: optText(100),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  status: z.enum(["ACTIVE", "DRAFT", "ARCHIVED"]),
  collectionIds: z.array(z.string()).max(50).default([]),
  options: z.array(z.object({ name: z.string().trim().min(1, "Option name is required").max(40), values: z.array(z.string().trim().min(1).max(60)).min(1, "Each option needs at least one value").max(50) })).max(3).default([]),
  variants: z.array(VariantIn).min(1, "A product needs at least one variant").max(100),
  media: z.array(z.object({ mediaId: z.string(), alt: z.string().trim().max(300).default("") })).max(30).default([]),
  trackStock: z.boolean().default(true),
  lowStockAt: z.number().int().min(0).max(100_000).default(3),
  allowBackorder: z.boolean().default(false),
  physical: z.boolean().default(true),
  weight: num.default(null),
  weightUnit: z.enum(["g", "kg", "oz", "lb"]).default("kg"),
  dims: z.object({ l: num.default(null), w: num.default(null), h: num.default(null), unit: z.enum(["mm", "cm", "in"]).default("cm") }).prefault({}),
  seoTitle: optText(70),
  seoDescription: optText(320),
  handle: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "URL handle may only contain letters, numbers and hyphens").max(100).optional().or(z.literal("")),
}).superRefine((d, ctx) => {
  const bad = (message: string, path: (string | number)[] = []) => ctx.addIssue({ code: "custom", message, path });
  const names = d.options.map((o) => o.name.toLowerCase());
  if (new Set(names).size !== names.length) bad("Option names must be different", ["options"]);
  const titles = d.variants.map((v) => v.title.toLowerCase());
  if (new Set(titles).size !== titles.length) bad("Two variants have the same name", ["variants"]);
  const skus = d.variants.map((v) => v.sku?.trim().toLowerCase()).filter(Boolean);
  if (new Set(skus).size !== skus.length) bad("Two variants share the same SKU", ["variants"]);
  const mediaIds = new Set(d.media.map((m) => m.mediaId));
  d.variants.forEach((v, i) => { if (v.imageMediaId && !mediaIds.has(v.imageMediaId)) bad("A variant image must be one of the product's images", ["variants", i, "imageMediaId"]); });
  if (d.status === "ACTIVE") {
    const live = d.variants.filter((v) => v.enabled);
    if (!live.length) bad("Enable at least one variant before making the product active", ["variants"]);
    if (live.some((v) => parseFloat(v.price) <= 0)) bad("Active products need a price above £0.00", ["variants"]);
  }
});

export type ProductInput = z.infer<typeof ProductIn>;
export const BulkIn = z.object({
  ids: z.array(z.string()).min(1, "Select at least one product").max(200),
  action: z.enum(["publish", "unpublish", "archive", "delete", "set_stock"]),
  stock: z.object({ mode: z.enum(["set", "add"]), quantity: z.number().int().min(-1_000_000).max(1_000_000) }).optional(),
});
