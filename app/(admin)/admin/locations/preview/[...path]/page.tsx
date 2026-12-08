import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { locationPages } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/admin";
import { LocationContentView } from "@/app/(client)/locations/location-content";
import "@/app/(client)/locations/locations.css";

export const metadata = { robots: { index: false, follow: false } };

export default async function PreviewLocation({ params }: { params: Promise<{ path: string[] }> }) {
  await requireAdmin();
  const path = (await params).path.join("/");
  const [row] = await db.select().from(locationPages).where(eq(locationPages.path, path));
  if (!row) notFound();
  return <>
    <Link className="mb-4 inline-block underline" href={`/admin/locations/${path}`}>Back to editor</Link>
    <div className="locations-design"><LocationContentView path={path} content={row.draft} preview /></div>
  </>;
}
