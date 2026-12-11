import type { ProductForm, VariantForm } from "./types";

type Opt = ProductForm["options"][number];
export const MAX_VARIANTS = 100;
const usable = (o: Opt) => o.name.trim() && o.values.length > 0;

export function combos(options: Opt[]): string[][] {
  return options.filter(usable).reduce<string[][]>((acc, o) => acc.flatMap((a) => o.values.map((v) => [...a, v])), [[]]);
}

const blank = (t?: VariantForm): VariantForm => ({
  title: "", optionValues: {}, price: t?.price ?? "", compareAt: t?.compareAt ?? "", cost: t?.cost ?? "",
  sku: "", barcode: "", stock: 0, enabled: true, imageMediaId: null,
});

/** Rebuilds the variant list for a set of options, keeping any variant whose option values still exist (matched by value, so renaming an option keeps its data). */
export function regenerate(f: ProductForm, options: Opt[]): { variants: VariantForm[]; tooMany: boolean } {
  const used = options.filter(usable);
  const template = f.variants[0];
  if (!used.length) {
    const keep = template ?? blank();
    return { variants: [{ ...keep, title: "Default", optionValues: {} }], tooMany: false };
  }
  const rows = combos(used);
  if (rows.length > MAX_VARIANTS) return { variants: f.variants, tooMany: true };
  const oldByKey = new Map(f.variants.map((v) => [Object.values(v.optionValues).join("\u0000"), v]));
  // A simple product (one "Default" variant) that gains options hands its price, SKU and stock to the first combination.
  const legacy = f.variants.length === 1 && Object.keys(f.variants[0].optionValues).length === 0 ? f.variants[0] : undefined;
  const variants = rows.map((vals, n) => {
    const optionValues = Object.fromEntries(used.map((o, i) => [o.name.trim(), vals[i]]));
    const old = oldByKey.get(vals.join("\u0000")) ?? (n === 0 ? legacy : undefined);
    return { ...(old ?? blank(template)), title: vals.join(" / "), optionValues };
  });
  return { variants, tooMany: false };
}
