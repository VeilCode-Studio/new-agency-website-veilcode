import Link from "next/link";
import { db } from "@/db/drizzle";
import { locationPages } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/admin";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { LocationEditor } from "@/components/admin/locations/LocationEditor";

export default async function AdminLocations({ searchParams }: { searchParams: Promise<{ create?: string }> }) {
  await requireAdmin();
  const rows = await db.select().from(locationPages).orderBy(locationPages.sortOrder, locationPages.path);
  const countries = rows.filter((row) => !row.path.includes("/")).map((row) => ({ path: row.path, name: row.draft.countryName }));
  const creating = (await searchParams).create === "yes";
  return <>
    <PageHeader title={creating ? "New location" : "Locations"}
      description="Manage country and city pages."
      action={<Button asChild><Link href={creating ? "/admin/locations" : "/admin/locations?create=yes"}>{creating ? "All locations" : "New location"}</Link></Button>} />
    {creating ? <LocationEditor countries={countries} /> : <Card>
      <CardContent>
        <ul className="divide-y">
          {rows.map((row) => {
            const parentLive = !row.path.includes("/") || rows.some((parent) => parent.path === row.path.split("/")[0] && parent.live);
            return <li key={row.path} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><Link href={`/admin/locations/${row.path}`} className="font-medium underline underline-offset-4">{row.draft.countryName}</Link>
                <p className="text-sm text-muted-foreground">/locations/{row.path}</p>
              </div>
              <Badge variant="outline">{row.live ? (parentLive ? "Published" : "Hidden with parent") : "Draft"}</Badge>
            </li>;
          })}
        </ul>
      </CardContent>
    </Card>}
  </>;
}
