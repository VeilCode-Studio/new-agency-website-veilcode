"use server";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { writeLocation } from "@/lib/locations/write";
import { locationKey } from "@/lib/locations/schema";

export async function deleteLocationPage(path: string, revision: number, _state: { error: string }, form: FormData) {
  await requireAdmin();
  const parsedPath = locationKey.safeParse(path);
  if (!parsedPath.success || !Number.isSafeInteger(revision) || revision < 1) return { error: "Reload the location list before deleting." };
  if (form.get("stage") !== "confirmed" || form.get("confirmation") !== `/locations/${path}` || form.get("acknowledge") !== "yes") {
    return { error: "Complete both confirmation steps and type the exact page URL." };
  }
  try {
    await writeLocation({ path, revision, intent: "delete", confirmedOriginalDelete: true }, async () => { await requireAdmin(); });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return { error: /query:|parameters:|postgres|connection|secret|api.key/i.test(message) ? "The location could not be deleted. Try again." : message || "The location could not be deleted." };
  }
  redirect("/admin/locations?deleted=yes");
}

export async function saveLocation(
  existingPath: string | null,
  revision: number,
  _state: { error: string },
  form: FormData,
) {
  await requireAdmin();
  const intent = form.get("intent");
  if (intent !== "draft" && intent !== "publish" && intent !== "unpublish") return { error: "Choose a publishing action." };
  const parent = form.get("parent");
  const slug = form.get("slug");
  const path = existingPath ?? (parent ? `${parent}/${slug}` : String(slug ?? ""));
  try {
    const content = intent === "unpublish" ? undefined : JSON.parse(String(form.get("content")));
    await writeLocation({ path, revision, create: !existingPath, intent, content }, async () => { await requireAdmin(); });
  } catch (error) {
    const issue = (error as { issues?: { path: PropertyKey[]; message: string }[] }).issues?.[0];
    if (issue) return { error: `${issue.path.join(" → ")}: ${issue.message}` };
    const message = error instanceof Error ? error.message : "";
    return { error: /query:|parameters:|postgres|connection|secret|api.key/i.test(message) ? "The location could not be saved. Try again." : message || "Check the location content and try again." };
  }
  redirect(`/admin/locations/${path}?saved=${intent}`);
}
