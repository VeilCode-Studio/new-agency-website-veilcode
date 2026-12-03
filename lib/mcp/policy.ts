import { z } from "zod";

export const CAPABILITIES = {
  content: "Read and edit content",
  publish: "Publish and unpublish content",
  delete: "Delete records and media",
  inquiries: "Read and manage inquiries",
  subscribers: "Read and manage newsletter subscribers",
  campaigns: "Read and edit newsletter campaigns",
  send: "Send newsletter campaigns",
  media: "Upload images",
  access: "Manage team access",
  settings: "Change chatbot settings",
} as const;
export type Capability = keyof typeof CAPABILITIES;
export const capabilitySchema = z.enum(Object.keys(CAPABILITIES) as [Capability, ...Capability[]]);
const permissions = Object.fromEntries(Object.keys(CAPABILITIES).map(key => [key, z.boolean()])) as Record<Capability, z.ZodBoolean>;
export const policySchema = z.object({
  enabled: z.boolean(),
  capabilities: z.object(permissions).strict(),
}).strict();
export type McpPolicy = z.infer<typeof policySchema>;
export const DEFAULT_POLICY: McpPolicy = {
  enabled: true,
  capabilities: Object.fromEntries(Object.keys(CAPABILITIES).map(key => [key, true])) as Record<Capability, boolean>,
};

export function parsePolicy(value: string | undefined): McpPolicy {
  if (value === undefined) return structuredClone(DEFAULT_POLICY);
  // Malformed saved controls fail closed. Never silently re-enable access.
  return policySchema.parse(JSON.parse(value));
}

export function checkPolicy(policy: McpPolicy, enabled: boolean, required: Capability[]) {
  if (!policy.enabled) throw new Error("MCP access is disabled by the owner.");
  if (!enabled) throw new Error("This agent connection is disabled by the owner.");
  for (const capability of required) {
    if (!policy.capabilities[capability]) throw new Error(`The owner disabled the ${capability} capability.`);
  }
}

export function mutationCapabilities(resource: string, action: "create" | "update" | "delete", currentPublished?: boolean, nextPublished?: boolean): Capability[] {
  const base: Capability = resource === "inquiries" ? "inquiries" : resource === "subscribers" ? "subscribers" : resource === "campaigns" ? "campaigns" : "content";
  const required: Capability[] = [base];
  if (action === "delete") required.push("delete");
  // Editing or deleting a live page is itself a publishing action.
  if (resource === "testimonials" || currentPublished || nextPublished) required.push("publish");
  return required;
}
