import "server-only";
import { asc, eq, getTableColumns, sql, type InferInsertModel } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { blogPosts, projects, services, seoPages, testimonials, jobOpenings, clientInquiries, newsletterSubscriptionTable, newsletterCampaigns } from "@/db/schema";
import { authorizeAgent, type AgentIdentity } from "./control";
import { mutationCapabilities, type Capability } from "./policy";
import { runMutation } from "./operations";
import { cleanRichText, contentSchemas } from "./schemas";
import { matchesRecordVersion } from "./version";

export type Resource = keyof typeof contentSchemas;
export const resourceSchema = z.enum(Object.keys(contentSchemas) as [Resource, ...Resource[]]);
export const recordIdSchema = z.union([z.number().int().positive(), z.string().min(1).max(100)]);
export const requestKeySchema = z.string().min(8).max(120).describe("Unique operation key. Reuse only for an identical retry; never reuse for a different change.");

function repository(table: PgTable, stringId = false) {
  const columns = getTableColumns(table);
  function where(id: string | number) {
    if (!stringId && (typeof id !== "number" || !Number.isInteger(id) || id <= 0)) throw new Error("This resource requires a positive numeric id.");
    if (stringId && typeof id !== "string") throw new Error("Services require a string id.");
    return eq(columns.id, id);
  }
  function publicColumns() {
    // Never expose newsletter confirmation tokens to agents.
    return Object.fromEntries(Object.entries(columns).filter(([key]) => !["confirmToken", "confirmTokenExpiresAt"].includes(key)));
  }
  const summaryKeys = ["id", "slug", "title", "name", "email", "subject", "published", "subscribed", "status", "updatedAt", "createdAt"];
  const summaryColumns = Object.fromEntries(Object.entries(columns).filter(([key]) => summaryKeys.includes(key)));
  return {
    list: async (limit: number, offset: number) => db.select(summaryColumns).from(table).orderBy(asc(columns.id)).limit(limit).offset(offset),
    get: async (id: string | number) => (await db.select(publicColumns()).from(table).where(where(id)).limit(1))[0] as Record<string, unknown> | undefined,
    create: async (data: Record<string, unknown>) => (await db.insert(table).values(data as InferInsertModel<PgTable>).returning({ id: columns.id }))[0],
    update: async (id: string | number, data: Record<string, unknown>, version?: string) => {
      const condition = version && columns.updatedAt ? sql`${where(id)} AND date_trunc('milliseconds', ${columns.updatedAt}) = ${new Date(version)}` : where(id);
      return (await db.update(table).set({ ...data, ...(columns.updatedAt ? { updatedAt: new Date() } : {}) }).where(condition).returning({ id: columns.id }))[0];
    },
    delete: async (id: string | number, version?: string) => {
      const condition = version && columns.updatedAt ? sql`${where(id)} AND date_trunc('milliseconds', ${columns.updatedAt}) = ${new Date(version)}` : where(id);
      return (await db.delete(table).where(condition).returning({ id: columns.id }))[0];
    },
  };
}
const repositories = {
  blogs: repository(blogPosts), projects: repository(projects), services: repository(services, true), seo_pages: repository(seoPages),
  testimonials: repository(testimonials), careers: repository(jobOpenings), inquiries: repository(clientInquiries),
  subscribers: repository(newsletterSubscriptionTable), campaigns: repository(newsletterCampaigns),
};
export function resourceCapability(resource: Resource): Capability {
  return resource === "inquiries" ? "inquiries" : resource === "subscribers" ? "subscribers" : resource === "campaigns" ? "campaigns" : "content";
}
export async function listRecords(identity: AgentIdentity, resource: Resource, limit: number, offset: number) {
  await authorizeAgent(identity, [resourceCapability(resource)]);
  const records = await repositories[resource].list(limit, offset);
  return { records, nextOffset: records.length === limit ? offset + limit : null };
}
export async function getRecord(identity: AgentIdentity, resource: Resource, id: string | number) {
  await authorizeAgent(identity, [resourceCapability(resource)]);
  const record = await repositories[resource].get(id);
  if (!record) throw new Error("Record not found.");
  return record;
}

function invalidateContent() {
  revalidatePath("/", "layout");
}

export async function mutateRecord(identity: AgentIdentity, resource: Resource, action: "create" | "update" | "delete", key: string, input: { id?: string | number; data?: Record<string, unknown>; expectedUpdatedAt?: string }) {
  const repo = repositories[resource];
  const actor = await authorizeAgent(identity, mutationCapabilities(resource, action));
  return runMutation(actor.connectionId, `${action}_${resource}`, key, input, async () => {
    const current = action !== "create" && input.id !== undefined ? await repo.get(input.id) : undefined;
    if (action !== "create" && !current) throw new Error("Record not found.");
    if (current?.updatedAt && !input.expectedUpdatedAt) throw new Error("Supply expectedUpdatedAt from the latest get_record result to avoid overwriting someone else's changes.");
    if (current?.updatedAt && !matchesRecordVersion(current.updatedAt, input.expectedUpdatedAt!)) throw new Error("Record changed. Read it again before editing.");
    if (resource === "campaigns" && current && current.status !== "draft") throw new Error("Only draft campaigns can be edited or deleted.");
    if (resource === "subscribers" && action !== "delete" && input.data?.subscribed === true && !current?.subscribed) throw new Error("Subscription requires the website's email confirmation flow. MCP cannot mark a new address confirmed.");
    let data: Record<string, unknown> = {};
    if (action !== "delete") {
      if (resource === "services" && action === "update" && input.data?.id !== undefined && input.data.id !== input.id) throw new Error("A service id cannot be changed.");
      const parsed = contentSchemas[resource].parse({ ...(action === "update" ? current : {}), ...input.data });
      data = cleanRichText(parsed);
      // Date coercion and defaults are applied by the shared content validators.
      if (resource === "campaigns" && action === "create") data.status = "draft";
      if (resource === "subscribers" && action === "update") {
        if (current?.email !== data.email) throw new Error("An existing subscriber email cannot be changed. Create a new unconfirmed record.");
        if (!data.subscribed) { data.confirmToken = null; data.confirmTokenExpiresAt = null; }
      }
    }
    // Refresh controls immediately before the write, including changes to live pages.
    await authorizeAgent(identity, mutationCapabilities(resource, action, current?.published === true, data.published === true));
    const changed = action === "create" ? await repo.create(data) : action === "update" ? await repo.update(input.id!, data, input.expectedUpdatedAt) : await repo.delete(input.id!, input.expectedUpdatedAt);
    if (!changed) throw new Error("Record changed or no longer exists. Read it again.");
    invalidateContent();
    return { resource, action, id: changed.id };
  });
}
