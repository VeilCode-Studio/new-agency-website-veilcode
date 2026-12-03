import "server-only";
import type { McpAuthOptions } from "@clerk/mcp-tools/next";

export function getMcpAuthOptions() {
  const resourceUrl = process.env.MCP_RESOURCE_URL;
  if (!resourceUrl) throw new Error("MCP_RESOURCE_URL is not configured.");
  const url = new URL(resourceUrl);
  if (url.pathname !== "/mcp" || url.search || url.hash || url.username || url.password || !(url.protocol === "https:" || url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) throw new Error("MCP_RESOURCE_URL must be the exact HTTPS /mcp endpoint (HTTP allowed on localhost only).");
  return { resourceUrl, requiredScopes: ["profile"], discoverable: false } satisfies McpAuthOptions;
}
