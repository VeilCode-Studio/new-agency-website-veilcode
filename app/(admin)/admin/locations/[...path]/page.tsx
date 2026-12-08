import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { locationPages } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/admin";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { LocationEditor } from "@/components/admin/locations/LocationEditor";
import { getLocationMarket } from "@/constants/locations";
import { LocationContentView } from "@/app/(client)/locations/location-content";
import { getLocationSections } from "@/lib/locations/sections";

export default async function EditLocation({ params, searchParams }: {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  await requireAdmin();
  const path = (await params).path.join("/");
  const [row] = await db.select().from(locationPages).where(eq(locationPages.path, path));
  if (!row) notFound();
  const saved = (await searchParams).saved;
  return <>
    <PageHeader title={row.draft.countryName} description={`/locations/${row.path}`}
      action={<div className="flex gap-2">
        <Button asChild variant="outline"><Link href="/admin/locations">All locations</Link></Button>
        <Button asChild variant="outline"><Link href={`/admin/locations/preview/${path}`}>Preview saved draft</Link></Button>
      </div>} />
    {saved && <p role="status" className="mb-4 text-sm">{saved === "publish" ? "Published." : saved === "unpublish" ? "Unpublished." : "Draft saved."}</p>}
    <LocationEditor key={row.revision} row={row} countries={[]} canUnpublish={!getLocationMarket(row.path)}
      initialPreview={<LocationContentView path={row.path} content={{ ...row.draft, sections: getLocationSections(row.draft) }} preview />} />
  </>;
}
