"use server";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { writeLocation } from "@/lib/locations/write";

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
