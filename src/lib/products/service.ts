import "server-only";
import { Prisma, type ProductStatus } from "@prisma/client";
import { db } from "../db";
import { HttpError } from "../apiAuth";
import { slugify } from "../slug";
import { cleanHtml } from "../sanitize";
import { deleteStored, imageUrl, srcset } from "../storage";
import { fromGrams, fromMm, penceToStr, toGrams, toMm, toPence, type DimUnit, type WeightUnit } from "../units";
import { ProductIn, type ProductInput } from "./schema";
import type { ProductForm, ProductRow } from "./types";

export const PAGE_SIZE = 20;
const gbp = (p: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(p / 100);

/* ------------------------------ admin list ------------------------------ */
export type ListParams = { q?: string; status?: string; collection?: string; stock?: string; sort?: string; page?: number };

export async function listProducts(p: ListParams) {
  const and: Prisma.ProductWhereInput[] = [];
  const q = p.q?.trim();
  if (q) and.push({ OR: [
    { title: { contains: q, mode: "insensitive" } }, { handle: { contains: q, mode: "insensitive" } },
    { vendor: { contains: q, mode: "insensitive" } }, { tags: { has: q.toLowerCase() } },
    { variants: { some: { sku: { contains: q, mode: "insensitive" } } } },
  ] });
  if (["ACTIVE", "DRAFT", "ARCHIVED"].includes(p.status ?? "")) and.push({ status: p.status as ProductStatus });
  if (p.collection) and.push({ collections: { some: { collectionId: p.collection } } });
  const avail: Prisma.VariantWhereInput = { enabled: true, OR: [{ trackStock: false }, { stock: { gt: 0 } }] };
  if (p.stock === "in") and.push({ variants: { some: avail } });
  if (p.stock === "out") and.push({ NOT: { variants: { some: avail } } });
  if (p.stock === "low") {
    const rows = await db.$queryRaw<{ id: string }[]>`SELECT DISTINCT "productId" AS id FROM "Variant" WHERE enabled AND "trackStock" AND stock > 0 AND stock <= "lowStockAt"`;
    and.push({ id: { in: rows.map((r) => r.id) } });
  }
  const where: Prisma.ProductWhereInput = { AND: and };

  const ids = (await db.product.findMany({ where, select: { id: true } })).map((r) => r.id);
  const total = ids.length, pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.floor(p.page ?? 1) || 1), pages), skip = (page - 1) * PAGE_SIZE;

  let pageIds: string[];
  if (p.sort === "price_asc" || p.sort === "price_desc") {
    const dir = p.sort === "price_asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const rows = await db.$queryRaw<{ id: string }[]>`
      SELECT p.id FROM "Product" p LEFT JOIN "Variant" v ON v."productId" = p.id AND v.enabled
      WHERE p.id = ANY(${ids}) GROUP BY p.id ORDER BY MIN(v."pricePence") ${dir} NULLS LAST, p.id LIMIT ${PAGE_SIZE} OFFSET ${skip}`;
    pageIds = rows.map((r) => r.id);
  } else {
    pageIds = (await db.product.findMany({ where, orderBy: { createdAt: p.sort === "created_asc" ? "asc" : "desc" }, skip, take: PAGE_SIZE, select: { id: true } })).map((r) => r.id);
  }

  const found = await db.product.findMany({
    where: { id: { in: pageIds } },
    include: {
      variants: { orderBy: { position: "asc" } },
      images: { orderBy: { position: "asc" }, take: 1, include: { media: true } },
      collections: { include: { collection: { select: { title: true } } } },
    },
  });
  const byId = new Map(found.map((x) => [x.id, x]));
  const rows: ProductRow[] = pageIds.flatMap((id) => {
    const x = byId.get(id); if (!x) return [];
    const live = x.variants.filter((v) => v.enabled);
    const tracked = live.filter((v) => v.trackStock);
    const prices = live.map((v) => v.pricePence);
    const stockTotal = tracked.reduce((a, v) => a + v.stock, 0);
    const stockState = tracked.length < live.length ? "in" : tracked.length === 0 ? "untracked"
      : stockTotal === 0 ? "out" : tracked.some((v) => v.stock <= v.lowStockAt) ? "low" : "in";
    const img = x.images[0]?.media;
    return [{
      id: x.id, title: x.title, handle: x.handle, status: x.status,
      thumb: img && img.kind === "image" ? imageUrl(img, 160) : null, thumbAlt: x.images[0]?.alt ?? x.title,
      skuLabel: x.variants.length > 1 ? `${x.variants.length} variants` : x.variants[0]?.sku ?? "—",
      stockLabel: tracked.length ? `${stockTotal} in stock${x.variants.length > 1 ? ` (${tracked.length} variants)` : ""}` : "Not tracked",
      stockState, collections: x.collections.map((c) => c.collection.title),
      priceLabel: !prices.length ? "—" : Math.min(...prices) === Math.max(...prices) ? gbp(prices[0]) : `${gbp(Math.min(...prices))} – ${gbp(Math.max(...prices))}`,
      createdAt: x.createdAt.toISOString(), variantCount: x.variants.length,
    }];
  });
  return { rows, total, page, pages };
}

/* ------------------------------ single product ------------------------------ */
export async function getProductForm(id: string): Promise<ProductForm | null> {
  const x = await db.product.findUnique({
    where: { id },
    include: { variants: { orderBy: { position: "asc" } }, images: { orderBy: { position: "asc" }, include: { media: true } }, collections: true },
  });
  if (!x) return null;
  const first = x.variants[0];
  const wu = x.weightUnit as WeightUnit, du = x.dimensionUnit as DimUnit;
  return {
    id: x.id, title: x.title, descriptionHtml: x.description ?? "", productType: x.productType ?? "", vendor: x.vendor ?? "",
    tags: x.tags, status: x.status, collectionIds: x.collections.map((c) => c.collectionId),
    options: x.options as ProductForm["options"],
    variants: x.variants.map((v) => ({
      id: v.id, title: v.title, optionValues: v.optionValues as Record<string, string>, price: penceToStr(v.pricePence),
      compareAt: penceToStr(v.comparePence), cost: penceToStr(v.costPence), sku: v.sku ?? "", barcode: v.barcode ?? "",
      stock: v.stock, enabled: v.enabled, imageMediaId: v.imageId,
    })),
    media: x.images.map((i) => ({ mediaId: i.mediaId, url: imageUrl(i.media, 400), kind: i.media.kind as "image" | "video", alt: i.alt ?? "" })),
    trackStock: first?.trackStock ?? true, lowStockAt: first?.lowStockAt ?? 3, allowBackorder: first?.allowBackorder ?? false,
    physical: x.physical, weight: fromGrams(x.weightGrams, wu), weightUnit: wu,
    dims: { l: fromMm(x.depthMm, du), w: fromMm(x.widthMm, du), h: fromMm(x.heightMm, du), unit: du },
    seoTitle: x.seoTitle ?? "", seoDescription: x.seoDescription ?? "", handle: x.handle,
  };
}

/* ------------------------------ create / update ------------------------------ */
export async function saveProduct(id: string | null, d: ProductInput): Promise<{ id: string }> {
  const removed: string[] = [];
  const out = await db.$transaction(async (tx) => {
    const collIds = [...new Set(d.collectionIds)], mediaIds = [...new Set(d.media.map((m) => m.mediaId))];
    if (collIds.length && (await tx.collection.count({ where: { id: { in: collIds } } })) !== collIds.length) throw new HttpError("One of the selected collections no longer exists.", 422);
    if (mediaIds.length && (await tx.media.count({ where: { id: { in: mediaIds } } })) !== mediaIds.length) throw new HttpError("One of the uploaded files no longer exists. Please upload it again.", 422);
    const existing = id ? await tx.product.findUnique({ where: { id }, select: { handle: true } }) : null;
    if (id && !existing) throw new HttpError("Product not found.", 404);

    let handle = d.handle || existing?.handle || slugify(d.title);
    const base = handle;
    for (let n = 1; await tx.product.findFirst({ where: { handle, ...(id ? { NOT: { id } } : {}) }, select: { id: true } }); ) {
      if (d.handle) throw new HttpError("That URL handle is already used by another product.", 409);
      handle = `${base}-${++n}`;
    }

    const data = {
      title: d.title, description: cleanHtml(d.descriptionHtml) || null, productType: d.productType || null, vendor: d.vendor || null,
      tags: [...new Set(d.tags.map((t) => t.toLowerCase()))], status: d.status, seoTitle: d.seoTitle || null, seoDescription: d.seoDescription || null,
      physical: d.physical, weightUnit: d.weightUnit, dimensionUnit: d.dims.unit,
      weightGrams: d.physical ? toGrams(d.weight, d.weightUnit) : null,
      depthMm: d.physical ? toMm(d.dims.l, d.dims.unit) : null, widthMm: d.physical ? toMm(d.dims.w, d.dims.unit) : null, heightMm: d.physical ? toMm(d.dims.h, d.dims.unit) : null,
      options: d.options.map((o) => ({ name: o.name, values: [...new Set(o.values)] })) as Prisma.InputJsonValue,
    };
    const product = id ? await tx.product.update({ where: { id }, data: { ...data, handle } }) : await tx.product.create({ data: { ...data, handle } });
    const pid = product.id;

    // variants
    const prev = new Map((await tx.variant.findMany({ where: { productId: pid } })).map((v) => [v.id, v]));
    const skus = d.variants.map((v) => v.sku?.trim()).filter(Boolean) as string[];
    if (skus.length) {
      const own = d.variants.map((v) => v.id).filter((x): x is string => !!x && prev.has(x));
      const clash = await tx.variant.findFirst({ where: { sku: { in: skus }, id: { notIn: own } }, select: { sku: true } });
      if (clash) throw new HttpError(`SKU “${clash.sku}” is already used by another product or variant.`, 409);
    }
    const keep: string[] = [];
    for (const [i, v] of d.variants.entries()) {
      const vd = {
        title: v.title, optionValues: v.optionValues as Prisma.InputJsonValue, position: i, enabled: v.enabled,
        pricePence: toPence(v.price) ?? 0, comparePence: toPence(v.compareAt), costPence: toPence(v.cost),
        sku: v.sku?.trim() || null, barcode: v.barcode?.trim() || null, stock: v.stock,
        trackStock: d.trackStock, lowStockAt: d.lowStockAt, allowBackorder: d.allowBackorder, imageId: v.imageMediaId || null,
      };
      const old = v.id ? prev.get(v.id) : undefined;
      if (old) {
        await tx.variant.update({ where: { id: old.id }, data: vd });
        keep.push(old.id);
        if (v.stock !== old.stock) await tx.inventoryMovement.create({ data: { variantId: old.id, delta: v.stock - old.stock, reason: "MANUAL_ADJUSTMENT", note: "Edited on product page" } });
      } else {
        const c = await tx.variant.create({ data: { ...vd, productId: pid } });
        keep.push(c.id);
        if (v.stock > 0) await tx.inventoryMovement.create({ data: { variantId: c.id, delta: v.stock, reason: "MANUAL_ADJUSTMENT", note: "Initial stock" } });
      }
    }
    await tx.variant.deleteMany({ where: { productId: pid, id: { notIn: keep } } });

    // media
    const imgs = await tx.productImage.findMany({ where: { productId: pid } });
    for (const im of imgs) if (!mediaIds.includes(im.mediaId)) { await tx.productImage.delete({ where: { id: im.id } }); removed.push(im.mediaId); }
    for (const [i, m] of d.media.entries()) {
      const ex = imgs.find((e) => e.mediaId === m.mediaId);
      if (ex) await tx.productImage.update({ where: { id: ex.id }, data: { position: i, alt: m.alt || null } });
      else await tx.productImage.create({ data: { productId: pid, mediaId: m.mediaId, position: i, alt: m.alt || null } });
    }

    // collections
    await tx.collectionProduct.deleteMany({ where: { productId: pid, collectionId: { notIn: collIds } } });
    const has = new Set((await tx.collectionProduct.findMany({ where: { productId: pid }, select: { collectionId: true } })).map((c) => c.collectionId));
    for (const cid of collIds) if (!has.has(cid)) {
      const max = await tx.collectionProduct.aggregate({ where: { collectionId: cid }, _max: { position: true } });
      await tx.collectionProduct.create({ data: { collectionId: cid, productId: pid, position: (max._max.position ?? -1) + 1 } });
    }
    return { id: pid };
  });
  await cleanupMedia(removed);
  return out;
}

/** Deletes media rows and files that nothing references any more. Safe to call with any ids. */
export async function cleanupMedia(ids: string[]) {
  for (const id of new Set(ids)) {
    const m = await db.media.findUnique({ where: { id }, include: { _count: { select: { productImages: true, variantImages: true } } } });
    if (!m || m._count.productImages > 0 || m._count.variantImages > 0) continue;
    if ((await db.collection.count({ where: { imageId: id } })) > 0) continue;
    await db.media.delete({ where: { id } }).catch(() => null);
    await deleteStored(m);
  }
}

export async function deleteProducts(ids: string[]) {
  const imgs = await db.productImage.findMany({ where: { productId: { in: ids } }, select: { mediaId: true } });
  const { count } = await db.product.deleteMany({ where: { id: { in: ids } } }); // variants, images and collection links cascade
  await cleanupMedia(imgs.map((i) => i.mediaId));
  return count;
}

export async function duplicateProduct(id: string) {
  const f = await getProductForm(id);
  if (!f) throw new HttpError("Product not found.", 404);
  const input = ProductIn.parse({ ...f, id: undefined, title: `Copy of ${f.title}`, status: "DRAFT", handle: "", variants: f.variants.map((v) => ({ ...v, id: undefined, sku: "" })) });
  return saveProduct(null, input);
}

export async function bulkAction(ids: string[], action: string, stock?: { mode: "set" | "add"; quantity: number }) {
  if (action === "delete") return { affected: await deleteProducts(ids), skipped: 0 };
  if (action === "archive" || action === "unpublish") {
    const r = await db.product.updateMany({ where: { id: { in: ids } }, data: { status: action === "archive" ? "ARCHIVED" : "DRAFT" } });
    return { affected: r.count, skipped: 0 };
  }
  if (action === "publish") {
    const ok = (await db.product.findMany({ where: { id: { in: ids }, variants: { some: { enabled: true, pricePence: { gt: 0 } } } }, select: { id: true } })).map((p) => p.id);
    await db.product.updateMany({ where: { id: { in: ok } }, data: { status: "ACTIVE" } });
    return { affected: ok.length, skipped: ids.length - ok.length }; // products with no priced, enabled variant stay unpublished
  }
  if (action === "set_stock" && stock) {
    return db.$transaction(async (tx) => {
      const vs = await tx.variant.findMany({ where: { productId: { in: ids }, trackStock: true } });
      let n = 0;
      for (const v of vs) {
        const next = Math.max(0, stock.mode === "set" ? stock.quantity : v.stock + stock.quantity);
        if (next === v.stock) continue;
        await tx.variant.update({ where: { id: v.id }, data: { stock: next } });
        await tx.inventoryMovement.create({ data: { variantId: v.id, delta: next - v.stock, reason: "MANUAL_ADJUSTMENT", note: "Bulk inventory update" } });
        n++;
      }
      return { affected: n, skipped: 0 };
    });
  }
  throw new HttpError("Unknown bulk action.", 422);
}

/* ------------------------------ single-variant helpers ------------------------------ */
export async function patchVariant(productId: string, variantId: string, patch: { price?: string; compareAt?: string | null; cost?: string | null; sku?: string | null; barcode?: string | null; stock?: number; enabled?: boolean; title?: string }) {
  return db.$transaction(async (tx) => {
    const v = await tx.variant.findFirst({ where: { id: variantId, productId } });
    if (!v) throw new HttpError("Variant not found.", 404);
    const data: Prisma.VariantUpdateInput = {};
    if (patch.price !== undefined) data.pricePence = toPence(patch.price) ?? 0;
    if (patch.compareAt !== undefined) data.comparePence = toPence(patch.compareAt);
    if (patch.cost !== undefined) data.costPence = toPence(patch.cost);
    if (patch.sku !== undefined) data.sku = patch.sku?.trim() || null;
    if (patch.barcode !== undefined) data.barcode = patch.barcode?.trim() || null;
    if (patch.enabled !== undefined) data.enabled = patch.enabled;
    if (patch.title !== undefined) data.title = patch.title;
    if (patch.stock !== undefined && patch.stock !== v.stock) {
      data.stock = patch.stock;
      await tx.inventoryMovement.create({ data: { variantId, delta: patch.stock - v.stock, reason: "MANUAL_ADJUSTMENT", note: "Variant API" } });
    }
    return tx.variant.update({ where: { id: variantId }, data });
  });
}
export async function removeVariant(productId: string, variantId: string) {
  const count = await db.variant.count({ where: { productId } });
  if (count <= 1) throw new HttpError("A product must keep at least one variant.", 409);
  const r = await db.variant.deleteMany({ where: { id: variantId, productId } });
  if (!r.count) throw new HttpError("Variant not found.", 404);
}

/* ------------------------------ storefront ------------------------------ */
type StoreProductRow = Prisma.ProductGetPayload<{ include: { variants: true; images: { include: { media: true } }; collections: { include: { collection: true } } } }>;
const storeInclude = { variants: { where: { enabled: true }, orderBy: { position: "asc" } }, images: { orderBy: { position: "asc" }, include: { media: true } }, collections: { include: { collection: true } } } as const;
const isAvail = (v: { trackStock: boolean; stock: number; allowBackorder: boolean }) => !v.trackStock || v.stock > 0 || v.allowBackorder;

function toStore(p: StoreProductRow) {
  const cheapest = p.variants.reduce((a, v) => (v.pricePence < a.pricePence ? v : a), p.variants[0]);
  const media = new Map(p.images.map((i) => [i.mediaId, i.media]));
  return {
    id: p.id, handle: p.handle, title: p.title, vendor: p.vendor, productType: p.productType, tags: p.tags,
    descriptionHtml: p.description ?? "", price: cheapest.pricePence / 100,
    compareAt: cheapest.comparePence && cheapest.comparePence > cheapest.pricePence ? cheapest.comparePence / 100 : 0,
    available: p.variants.some(isAvail), options: p.options,
    collections: p.collections.filter((c) => c.collection.status === "PUBLISHED").map((c) => c.collection.handle),
    images: p.images.map((i) => ({ url: imageUrl(i.media, 1024), srcset: srcset(i.media), alt: i.alt ?? p.title, kind: i.media.kind })),
    variants: p.variants.map((v) => ({
      id: v.id, title: v.title, optionValues: v.optionValues, price: v.pricePence / 100,
      compareAt: v.comparePence && v.comparePence > v.pricePence ? v.comparePence / 100 : 0, available: isAvail(v),
      image: v.imageId && media.get(v.imageId) ? { url: imageUrl(media.get(v.imageId)!, 1024), srcset: srcset(media.get(v.imageId)!) } : null,
    })),
  };
}

/** Public catalogue: only ACTIVE products with at least one enabled variant, only PUBLISHED collections. */
export async function storeCatalog() {
  const [collections, products] = await Promise.all([
    db.collection.findMany({ where: { status: "PUBLISHED" }, orderBy: [{ position: "asc" }, { title: "asc" }], select: { handle: true, title: true, description: true } }),
    db.product.findMany({ where: { status: "ACTIVE", variants: { some: { enabled: true } } }, orderBy: { createdAt: "desc" }, include: storeInclude }),
  ]);
  return { collections, products: products.map(toStore) };
}
export async function storeProduct(handle: string) {
  const p = await db.product.findFirst({ where: { handle, status: "ACTIVE", variants: { some: { enabled: true } } }, include: storeInclude });
  return p ? toStore(p) : null;
}
