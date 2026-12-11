// Shared by server and client code (no server-only imports).
export type ProductStatusT = "ACTIVE" | "DRAFT" | "ARCHIVED";
export type VariantForm = {
  id?: string; title: string; optionValues: Record<string, string>;
  price: string; compareAt: string; cost: string; sku: string; barcode: string;
  stock: number; enabled: boolean; imageMediaId: string | null;
};
export type MediaItem = { mediaId: string; url: string; kind: "image" | "video"; alt: string };
export type ProductForm = {
  id?: string; title: string; descriptionHtml: string; productType: string; vendor: string; tags: string[];
  status: ProductStatusT; collectionIds: string[]; options: { name: string; values: string[] }[];
  variants: VariantForm[]; media: MediaItem[];
  trackStock: boolean; lowStockAt: number; allowBackorder: boolean;
  physical: boolean; weight: number | null; weightUnit: "g" | "kg" | "oz" | "lb";
  dims: { l: number | null; w: number | null; h: number | null; unit: "mm" | "cm" | "in" };
  seoTitle: string; seoDescription: string; handle: string;
};
export type ProductRow = {
  id: string; title: string; handle: string; status: ProductStatusT; thumb: string | null; thumbAlt: string;
  skuLabel: string; stockLabel: string; stockState: "in" | "low" | "out" | "untracked"; collections: string[];
  priceLabel: string; createdAt: string; variantCount: number;
};
export type CollectionLite = { id: string; title: string; handle: string };
