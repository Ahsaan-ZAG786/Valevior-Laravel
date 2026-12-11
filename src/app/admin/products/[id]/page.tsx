import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import ProductForm from "@/components/admin/ProductForm";
import { getProductForm } from "@/lib/products/service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit product | VALEVOIR Admin" };

export default async function EditProduct(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const [initial, collections] = await Promise.all([getProductForm(params.id), db.collection.findMany({ orderBy: [{ position: "asc" }, { title: "asc" }], select: { id: true, title: true, handle: true } })]);
  if (!initial) notFound();
  return <ProductForm key={params.id} initial={initial} collections={collections} isNew={false} />;
}
