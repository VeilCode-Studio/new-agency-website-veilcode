import "server-only";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { mcpOperations } from "@/db/schema";

export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(",")}}`;
  return JSON.stringify(value);
}

export async function runMutation(connectionId: string, tool: string, requestKey: string, input: unknown, action: () => Promise<Record<string, unknown>>) {
  const id = createHash("sha256").update(`${connectionId}\0${requestKey}`).digest("hex");
  const fingerprint = createHash("sha256").update(stableJson({ tool, input })).digest("hex");
  const [claim] = await db.insert(mcpOperations).values({ id, connectionId, tool, fingerprint, status: "started" }).onConflictDoNothing().returning();
  if (!claim) {
    const [existing] = await db.select().from(mcpOperations).where(eq(mcpOperations.id, id));
    if (existing?.fingerprint !== fingerprint) throw new Error("requestKey was already used for a different operation. Use a new key.");
    if (existing.status === "completed" && existing.result) return { ...existing.result, replayed: true };
    throw new Error("This operation already started. Inspect the record before retrying; an interrupted request may have applied changes.");
  }
  try {
    const result = await action();
    await db.update(mcpOperations).set({ status: "completed", result, finishedAt: new Date() }).where(eq(mcpOperations.id, id));
    return result;
  } catch (error) {
    // A failed external request can still have side effects. Do not auto-retry.
    await db.update(mcpOperations).set({ status: "failed", finishedAt: new Date() }).where(eq(mcpOperations.id, id));
    throw error;
  }
}
