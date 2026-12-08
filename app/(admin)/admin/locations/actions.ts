"use server";

import { and, eq, isNotNull } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db/drizzle";
import { locationPages } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/admin";
import { locationContent, locationDraft, locationKey } from "@/lib/locations/schema";
import { LIVE_LOCATIONS_TAG } from "@/lib/locations/read";
import { getLocationMarket, getMarketCountryCode } from "@/constants/locations";
import { cleanRichText } from "@/lib/mcp/schemas";

export async function saveLocation(
  existingPath: string | null,
  revision: number,
  _state: { error: string },
  form: FormData,
) {
  await requireAdmin();
  const intent = form.get("intent");
  if (intent !== "draft" && intent !== "publish" && intent !== "unpublish") {
    return { error: "Choose a publishing action." };
  }

  const parent = form.get("parent");
  const slug = form.get("slug");
  const key = locationKey.safeParse(existingPath ?? (parent ? `${parent}/${slug}` : slug));
  if (!key.success) return { error: "Enter a slug with lowercase letters, numbers and hyphens." };
  const path = key.data;
  const [country, city] = path.split("/");
  const original = !city ? getLocationMarket(country) : null;
  if (original && intent === "unpublish") {
    return { error: "This country page is part of the site's main navigation and must stay published." };
  }

  let draft;
  if (intent !== "unpublish") {
    try {
      const schema = intent === "publish" ? locationContent : locationDraft;
      draft = cleanRichText(schema.parse(JSON.parse(String(form.get("content")))));
    } catch (error) {
      const issue = (error as { issues?: { path: PropertyKey[]; message: string }[] }).issues?.[0];
      return { error: issue ? `${issue.path.join(" → ")}: ${issue.message}` : "Check the location content and try again." };
    }
  }
  if (original && intent === "publish" && draft?.countryCode !== getMarketCountryCode(original)) {
    return { error: "Keep the original country code for this existing regional URL." };
  }

  try {
    if (city && intent === "publish") {
      const [parentPage] = await db.select({ path: locationPages.path }).from(locationPages)
        .where(and(eq(locationPages.path, country), isNotNull(locationPages.live)));
      if (!parentPage) return { error: "Publish the parent country before publishing this city." };
    }

    const now = new Date();
    if (!existingPath && !draft) return { error: "Save the page before unpublishing." };
    const updated = existingPath
      ? await db.update(locationPages).set({
          revision: revision + 1,
          ...(draft && { draft }),
          ...(intent === "publish" && { live: draft, publishedAt: now }),
          ...(intent === "unpublish" && { live: null, publishedAt: null }),
        }).where(and(eq(locationPages.path, path), eq(locationPages.revision, revision))).returning({ path: locationPages.path })
      : await db.insert(locationPages).values({
          path,
          draft: draft!,
          ...(intent === "publish" && { live: draft, publishedAt: now }),
        }).onConflictDoNothing().returning({ path: locationPages.path });

    if (!updated.length) {
      return { error: existingPath ? "This page changed in another session. Reload before saving again." : "This location URL is already in use." };
    }
  } catch (error) {
    console.error("[locations] save failed", error);
    return { error: "The page could not be saved. Try again." };
  }
  if (intent !== "draft") {
    updateTag(LIVE_LOCATIONS_TAG);
    revalidatePath("/locations", "layout");
    revalidatePath("/sitemap.xml");
    revalidatePath("/seo/[slug]", "page");
  }
  revalidatePath("/admin/locations");
  redirect(`/admin/locations/${path}?saved=${intent}`);
}
