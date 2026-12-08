import "server-only";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "@/db/drizzle";
import { locationPages } from "@/db/schema";
import { locationContent, locationDraft, locationKey, validateLocationSections } from "./schema";
import { LIVE_LOCATIONS_TAG } from "./read";
import { getLocationMarket, getMarketCountryCode } from "@/constants/locations";
import { cleanRichText } from "@/lib/mcp/schemas";

export type LocationIntent = "draft" | "publish" | "unpublish" | "delete";
type WriteLocationInput = {
  path: string;
  create?: boolean;
  /** Only the admin's server-validated typed confirmation can opt into deleting an original country. */
  confirmedOriginalDelete?: boolean;
  revision?: number;
  intent: LocationIntent;
  content?: Record<string, unknown>;
};

export async function writeLocation(input: WriteLocationInput, beforeWrite: (published: boolean) => Promise<void>) {
  const path = locationKey.parse(input.path);
  const [country, city] = path.split("/");
  const [current] = await db.select().from(locationPages).where(eq(locationPages.path, path)).limit(1);
  if (input.create && current) throw new Error("This location URL is already in use.");
  if (!input.create && !current) throw new Error("Location not found.");
  if (current && current.revision !== input.revision) throw new Error("Location changed. Read it again and supply its latest revision.");
  if (input.create && (input.intent === "delete" || input.intent === "unpublish")) throw new Error("Create a draft before changing publication status.");

  const original = !city ? getLocationMarket(country) : null;
  if (original && (input.intent === "unpublish" || (input.intent === "delete" && !input.confirmedOriginalDelete))) {
    throw new Error("This country page is part of the site's main navigation and must stay published.");
  }
  let draft = current?.draft;
  if (input.intent === "draft" || input.intent === "publish") {
    const validator = input.intent === "publish" ? locationContent : locationDraft;
    draft = cleanRichText(validator.parse({ ...current?.draft, ...input.content }));
    if (input.intent === "publish") validateLocationSections(draft);
    if (original && input.intent === "publish" && draft.countryCode !== getMarketCountryCode(original)) {
      throw new Error("Keep the original country code for this existing regional URL.");
    }
  }
  if (city && input.intent !== "delete" && input.intent !== "unpublish") {
    const [parent] = await db.select({ path: locationPages.path }).from(locationPages).where(
      input.intent === "publish"
        ? and(eq(locationPages.path, country), isNotNull(locationPages.live))
        : eq(locationPages.path, country),
    ).limit(1);
    if (!parent) throw new Error(input.intent === "publish" ? "Publish the parent country before publishing this city." : "Create the parent country before creating this city.");
  }
  await beforeWrite(Boolean(current?.live) || input.intent === "publish");
  const version = and(eq(locationPages.path, path), eq(locationPages.revision, current?.revision ?? 0));
  let changed;
  if (input.intent === "delete") {
    changed = (await db.delete(locationPages).where(and(
      version,
      sql`NOT EXISTS (SELECT 1 FROM location_pages AS child WHERE child.path LIKE ${path + "/%"})`,
    )).returning({ path: locationPages.path }))[0];
    if (!changed) throw new Error("Location changed or has child cities. Read it again before deleting.");
  } else if (input.create) {
    changed = (await db.insert(locationPages).values({
      path,
      draft: draft!,
      ...(input.intent === "publish" && { live: draft, publishedAt: new Date() }),
    }).onConflictDoNothing().returning({ path: locationPages.path, revision: locationPages.revision }))[0];
  } else {
    changed = (await db.update(locationPages).set({
      revision: current!.revision + 1,
      ...(input.intent === "draft" || input.intent === "publish" ? { draft } : {}),
      ...(input.intent === "publish" && { live: draft, publishedAt: new Date() }),
      ...(input.intent === "unpublish" && { live: null, publishedAt: null }),
    }).where(version).returning({ path: locationPages.path, revision: locationPages.revision }))[0];
  }
  if (!changed) throw new Error("Location changed or already exists. Read it again.");
  revalidatePath("/admin/locations", "layout");
  if (input.intent !== "draft") {
    revalidateTag(LIVE_LOCATIONS_TAG, { expire: 0 });
    revalidatePath("/locations", "layout");
    revalidatePath("/sitemap.xml");
    revalidatePath("/seo/[slug]", "page");
  }
  return changed;
}
