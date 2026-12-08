import Link from "next/link";
import { db } from "@/db/drizzle";
import { locationPages } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/admin";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { LocationEditor } from "@/components/admin/locations/LocationEditor";
import { LocationStatus } from "@/components/admin/locations/LocationStatus";
import { DeleteLocationButton } from "@/components/admin/locations/DeleteLocationButton";
import { LocationContentView } from "@/app/(client)/locations/location-content";
import { locationDraft } from "@/lib/locations/schema";
import { getLocationMarket } from "@/constants/locations";
import { Pencil } from "lucide-react";

export default async function AdminLocations({ searchParams }: { searchParams: Promise<{ create?: string; deleted?: string }> }) {
  await requireAdmin();
  const rows = await db.select().from(locationPages).orderBy(locationPages.sortOrder, locationPages.path);
  const countries = rows.filter((row) => !row.path.includes("/")).map((row) => ({ path: row.path, name: row.draft.countryName }));
  const params = await searchParams;
  const creating = params.create === "yes";
  return <>
    <PageHeader title={creating ? "New location" : "Locations"}
      description="Manage country and city pages."
      action={<Button asChild><Link href={creating ? "/admin/locations" : "/admin/locations?create=yes"}>{creating ? "All locations" : "New location"}</Link></Button>} />
    {params.deleted === "yes" && <p role="status" className="mb-4 text-sm">Location deleted.</p>}
    {creating ? <LocationEditor countries={countries} initialPreview={<LocationContentView path="preview" content={locationDraft.parse({ countryName: "New location", eyebrow: "", painPoints: [], deliveryNotes: [], industries: [], serviceFocus: [], faqs: [] })} preview />} /> : <Card>
      <CardContent>
        <ul className="divide-y">
          {rows.map((row) => {
            const parentLive = !row.path.includes("/") || rows.some((parent) => parent.path === row.path.split("/")[0] && parent.live);
            return <li key={row.path} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0"><Link href={`/admin/locations/${row.path}`} className="font-medium underline underline-offset-4">{row.draft.countryName}</Link>
                <p className="break-all text-sm text-muted-foreground">/locations/{row.path}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <LocationStatus published={Boolean(row.live)} parentLive={parentLive} />
                <Button asChild size="sm" variant="outline"><Link href={`/admin/locations/${row.path}`}><Pencil aria-hidden="true" />Edit</Link></Button>
                <DeleteLocationButton path={row.path} name={row.draft.countryName} revision={row.revision} published={Boolean(row.live)} original={Boolean(getLocationMarket(row.path))} hasChildren={rows.some((child) => child.path.startsWith(row.path + "/"))} />
              </div>
            </li>;
          })}
        </ul>
      </CardContent>
    </Card>}
  </>;
}
