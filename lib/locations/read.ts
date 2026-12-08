import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { isNotNull } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { locationPages } from "@/db/schema";
import { pageUrl } from "@/lib/seo/site";
import { locationAlternateLanguages } from "@/lib/seo/locationAlternates";

export const LIVE_LOCATIONS_TAG = "live-locations";

export const getLiveLocations = cache(unstable_cache(async () => {
  const rows = await db.select({
    path: locationPages.path,
    content: locationPages.live,
    publishedAt: locationPages.publishedAt,
  }).from(locationPages).where(isNotNull(locationPages.live)).orderBy(locationPages.sortOrder, locationPages.path);
  const countries = new Set(rows.filter(({ path }) => !path.includes("/")).map(({ path }) => path));
  return rows.flatMap(({ path, content, publishedAt }) =>
    content && countries.has(path.split("/")[0]) ? [{ path, content, publishedAt }] : []);
}, ["live-locations"], { tags: [LIVE_LOCATIONS_TAG], revalidate: 300 }));

export function locationLanguages(rows: Awaited<ReturnType<typeof getLiveLocations>>) {
  const urls = new Set(rows.map(({ path }) => pageUrl(`/locations/${path}`)));
  return Object.fromEntries(Object.entries(locationAlternateLanguages).filter(
    ([language, url]) => language === "x-default" || urls.has(url),
  ));
}
