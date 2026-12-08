import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { locationPages } from "@/db/schema";
import { authorizeAgent, type AgentIdentity } from "./control";
import { runMutation } from "./operations";
import { writeLocation, type LocationIntent } from "@/lib/locations/write";
import type { Capability } from "./policy";

export async function listLocations(actor: AgentIdentity, limit: number, offset: number) {
  await authorizeAgent(actor, ["content"]);
  const rows = await db.select({
    path: locationPages.path, revision: locationPages.revision,
    name: sql<string>`${locationPages.draft}->>'countryName'`,
    countryCode: sql<string>`${locationPages.draft}->>'countryCode'`,
    published: sql<boolean>`${locationPages.live} IS NOT NULL`,
  }).from(locationPages).orderBy(asc(locationPages.path)).limit(limit).offset(offset);
  return {
    records: rows.map((row) => ({
      ...row, parentPath: row.path.includes("/") ? row.path.split("/")[0] : null,
    })),
    nextOffset: rows.length === limit ? offset + limit : null,
  };
}

export async function getLocation(actor: AgentIdentity, path: string) {
  await authorizeAgent(actor, ["content"]);
  const [row] = await db.select().from(locationPages).where(eq(locationPages.path, path)).limit(1);
  if (!row) throw new Error("Location not found.");
  return row;
}

export async function mutateLocation(actor: AgentIdentity, intent: LocationIntent, key: string, input: {
  path: string; expectedRevision?: number; content?: Record<string, unknown>; create?: boolean;
}) {
  const required: Capability[] = ["content"];
  if (intent === "publish" || intent === "unpublish") required.push("publish");
  if (intent === "delete") required.push("delete");
  const connection = await authorizeAgent(actor, required);
  return runMutation(connection.connectionId, `location_${input.create ? "create" : intent}`, key, input, async () => {
    const changed = await writeLocation({
      path: input.path, create: input.create, revision: input.expectedRevision, intent, content: input.content,
    }, async (published) => {
      await authorizeAgent(actor, [...new Set<Capability>([...required, ...(published ? ["publish" as const] : [])])]);
    });
    return { ...changed, action: input.create ? "create" : intent };
  });
}
