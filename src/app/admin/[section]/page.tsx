import { notFound } from "next/navigation";

const SECTIONS: Record<string, { title: string; stage: string }> = {
  collections: { title: "Collections", stage: "a later stage" }, customers: { title: "Customers", stage: "Stage 4" }, discounts: { title: "Discounts", stage: "Stage 4" },
  pages: { title: "Content & Pages", stage: "Stage 5" }, blog: { title: "Blog", stage: "Stage 5" },
  theme: { title: "Theme Editor", stage: "Stage 5" }, media: { title: "Media Library", stage: "a later stage" },
  analytics: { title: "Analytics", stage: "Stage 4" },
};

export async function generateMetadata(props: { params: Promise<{ section: string }> }) {
  const params = await props.params;
  return { title: `${SECTIONS[params.section]?.title ?? "Admin"} | VALEVOIR Admin` };
}

export default async function Section(props: { params: Promise<{ section: string }> }) {
  const params = await props.params;
  const s = SECTIONS[params.section];
  if (!s) notFound();
  return (
    <>
      <h1 className="page-title">{s.title}</h1>
      <div className="card empty"><b>Not built yet</b><p>This section is planned for {s.stage}.</p></div>
    </>
  );
}
