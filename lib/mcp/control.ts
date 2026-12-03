import "server-only";
import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { clerkClient } from "@clerk/nextjs/server";
import { db } from "@/db/drizzle";
import { admins, appSettings, mcpConnections, mcpOperations } from "@/db/schema";
import { isBootstrapAdminEmail } from "@/lib/auth/admin";
import { checkPolicy, parsePolicy, type Capability } from "./policy";

export const MCP_POLICY_KEY = "mcp_policy";
export type AgentIdentity = { userId: string; clientId: string };

export async function readPolicy() {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, MCP_POLICY_KEY));
  return { policy: parsePolicy(row?.value), revision: row?.value ?? null };
}

export async function authorizeAgent(identity: AgentIdentity, required: Capability[]) {
  // Do not use currentUser(): MCP uses OAuth bearer tokens, not browser cookies.
  const clerk = await clerkClient();
  const user = await clerk.users.getUser(identity.userId);
  const primary = user.emailAddresses.find(email => email.id === user.primaryEmailAddressId);
  if (!primary || primary.verification?.status !== "verified") throw new Error("A verified primary email is required.");
  const email = primary.emailAddress.toLowerCase();
  const [admin] = await db.select({ id: admins.id }).from(admins).where(eq(admins.email, email)).limit(1);
  if (!admin && !isBootstrapAdminEmail(email)) throw new Error("This account does not have website admin access.");
  const id = createHash("sha256").update(`${identity.userId}\0${identity.clientId}`).digest("hex");
  await db.insert(mcpConnections).values({ id, ...identity, email }).onConflictDoNothing();
  const [[connection], { policy }] = await Promise.all([
    db.select().from(mcpConnections).where(eq(mcpConnections.id, id)), readPolicy(),
  ]);
  if (!connection) throw new Error("Agent connection could not be verified.");
  checkPolicy(policy, connection.enabled, required);
  await db.update(mcpConnections).set({ email, lastSeenAt: new Date() }).where(eq(mcpConnections.id, id));
  return { ...identity, connectionId: id, email, policy };
}

export async function agentDashboard() {
  const [{ policy, revision }, connections, activity] = await Promise.all([
    readPolicy(),
    db.select().from(mcpConnections).orderBy(desc(mcpConnections.lastSeenAt)).limit(100),
    db.select({ id: mcpOperations.id, connectionId: mcpOperations.connectionId, tool: mcpOperations.tool, status: mcpOperations.status, result: mcpOperations.result, createdAt: mcpOperations.createdAt }).from(mcpOperations).orderBy(desc(mcpOperations.createdAt)).limit(50),
  ]);
  return { policy, revision, connections, activity };
}

export async function updateConnection(id: string, enabled: boolean) {
  return db.update(mcpConnections).set({ enabled }).where(and(eq(mcpConnections.id, id))).returning({ id: mcpConnections.id });
}
