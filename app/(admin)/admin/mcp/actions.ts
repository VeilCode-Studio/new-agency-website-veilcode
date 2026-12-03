"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/db/drizzle";
import { appSettings } from "@/db/schema";
import { MCP_POLICY_KEY, updateConnection } from "@/lib/mcp/control";
import { policySchema, type McpPolicy } from "@/lib/mcp/policy";

async function requireOwner() {
  const admin = await requireAdmin();
  if (!admin.isBootstrap) throw new Error("Only the website owner in ADMIN_EMAILS can change agent controls.");
}

export async function saveMcpPolicy(input: McpPolicy, revision: string | null) {
  await requireOwner();
  const parsed = policySchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid agent controls." };
  if (revision !== null && typeof revision !== "string") return { error: "Invalid settings revision." };
  // Compare-and-swap prevents one browser tab from silently undoing another.
  const value = JSON.stringify(parsed.data);
  try {
    const changed = revision === null
      ? await db.insert(appSettings).values({ key: MCP_POLICY_KEY, value }).onConflictDoNothing().returning()
      : await db.update(appSettings).set({ value, updatedAt: new Date() }).where(and(eq(appSettings.key, MCP_POLICY_KEY), eq(appSettings.value, revision))).returning();
    if (!changed.length) return { error: "Controls changed in another tab. Refresh before saving." };
    revalidatePath("/admin/mcp");
    return { revision: value };
  } catch { return { error: "Controls could not be saved. Existing permissions are unchanged." }; }
}

export async function setMcpConnectionEnabled(id: string, enabled: boolean) {
  await requireOwner();
  if (!z.string().regex(/^[a-f0-9]{64}$/).safeParse(id).success || typeof enabled !== "boolean") return { error: "Invalid connection." };
  try {
    const rows = await updateConnection(id, enabled);
    if (!rows.length) return { error: "Connection no longer exists." };
    revalidatePath("/admin/mcp");
    return { ok: true };
  } catch { return { error: "Connection could not be updated." }; }
}
