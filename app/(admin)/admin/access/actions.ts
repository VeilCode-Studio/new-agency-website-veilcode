"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { admins } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/admin";
import { sendAdminInvitation } from "@/lib/admin-invitations";

const addSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  name: z.string().trim().max(120).optional(),
  requestKey: z.uuid(),
});

export type AddAdminState = {
  ok: boolean;
  error?: string;
  message?: string;
};

export async function addAdminAction(
  _prev: AddAdminState,
  formData: FormData,
): Promise<AddAdminState> {
  const me = await requireAdmin();

  const parsed = addSchema.safeParse({
    email: formData.get("email"),
    name: formData.get("name") || undefined,
    requestKey: formData.get("requestKey"),
  });

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const { email, name } = parsed.data;

  const [existing] = await db
    .select()
    .from(admins)
    .where(eq(admins.email, email))
    .limit(1);

  if (existing) {
    return { ok: false, error: "That email already has admin access." };
  }

  const [created] = await db.insert(admins).values({
    email,
    name: name && name.length > 0 ? name : null,
    addedBy: me.email,
  }).onConflictDoNothing().returning({ id: admins.id });
  if (!created) return { ok: false, error: "That email already has admin access. Use Send invitation beside their name." };

  revalidatePath("/admin/access");
  try {
    const result = await sendAdminInvitation(email, parsed.data.requestKey);
    return result.ok
      ? { ok: true, message: "Admin access granted and invitation sent." }
      : { ok: true, error: "Admin access was granted, but the invitation email failed. Use Send invitation beside their name." };
  } catch {
    return { ok: true, error: "Admin access was granted, but email delivery could not be confirmed. Retry Send invitation." };
  }
}

export async function sendInvitationAction(
  email: string,
  requestKey: string,
  _previous: AddAdminState,
  _form: FormData,
): Promise<AddAdminState> {
  await requireAdmin();
  const parsed = addSchema.safeParse({ email, requestKey });
  if (!parsed.success) return { ok: false, error: "Invalid invitation request. Reload and try again." };
  const [target] = await db.select({ email: admins.email }).from(admins).where(eq(admins.email, parsed.data.email)).limit(1);
  if (!target) return { ok: false, error: "This teammate no longer has admin access." };
  try {
    const result = await sendAdminInvitation(target.email, parsed.data.requestKey);
    return result.ok ? { ok: true, message: "Invitation sent." } : result;
  } catch {
    return { ok: false, error: "Email delivery could not be confirmed. Try again." };
  }
}

export async function removeAdminAction(formData: FormData): Promise<void> {
  const me = await requireAdmin();
  const id = Number(formData.get("id"));
  if (!Number.isFinite(id)) return;

  const [target] = await db.select().from(admins).where(eq(admins.id, id)).limit(1);
  if (!target) return;

  if (target.email.toLowerCase() === me.email.toLowerCase()) {
    throw new Error("You cannot remove your own admin access.");
  }

  await db.delete(admins).where(eq(admins.id, id));
  revalidatePath("/admin/access");
}
