"use server";

import { requireAdmin } from "@/lib/auth/admin";
import { locationDraft, locationKey } from "@/lib/locations/schema";
import { cleanRichText } from "@/lib/mcp/schemas";
import { LocationContentView } from "@/app/(client)/locations/location-content";

/** Returns a server-rendered preview; it never writes a record or changes live content. */
export async function renderLocationPreview(path: string, serialized: string) {
  await requireAdmin();
  if (serialized.length > 400000) return { error: "This draft is too large to preview." };
  try {
    const input = JSON.parse(serialized);
    const content = cleanRichText(locationDraft.parse({ ...input, countryName: input.countryName || "New location" }));
    const previewPath = locationKey.safeParse(path);
    return { view: <LocationContentView path={previewPath.success ? previewPath.data : "preview"} content={content} preview /> };
  } catch {
    return { error: "Complete the highlighted section fields to refresh the preview. Your changes are still in the editor." };
  }
}
