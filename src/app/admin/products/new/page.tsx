import { db } from "@/lib/db";
import ProductForm from "@/components/admin/ProductForm";
import type { ProductForm as PF } from "@/lib/products/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add product | VALEVOIR Admin" };

const blank: PF = {
  title: "", descriptionHtml: "", productType: "", vendor: "", tags: [], status: "DRAFT", collectionIds: [], options: [],
  variants: [{ title: "Default", optionValues: {}, price: "", compareAt: "", cost: "", sku: "", barcode: "", stock: 0, enabled: true, imageMediaId: null }],
  media: [], trackStock: true, lowStockAt: 3, allowBackorder: false, physical: true, weight: null, weightUnit: "kg",
  dims: { l: null, w: null, h: null, unit: "cm" }, seoTitle: "", seoDescription: "", handle: "",
};

export default async function NewProduct() {
  const collections = await db.collection.findMany({ orderBy: [{ position: "asc" }, { title: "asc" }], select: { id: true, title: true, handle: true } });
  return <ProductForm initial={blank} collections={collections} isNew />;
}
