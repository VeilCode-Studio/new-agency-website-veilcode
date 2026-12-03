import { withClerkMcpAuth } from "@clerk/mcp-tools/next";
import { getMcpAuthOptions } from "@/lib/mcp/config";
import { mcpHandler } from "@/lib/mcp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, MCP-Protocol-Version, MCP-Session-Id, Mcp-Method, Mcp-Name, Last-Event-ID",
  "Access-Control-Expose-Headers": "WWW-Authenticate, MCP-Session-Id, MCP-Protocol-Version",
  "Cache-Control": "no-store",
};
async function handle(request: Request) {
  let options;
  try { options = getMcpAuthOptions(); } catch {
    return Response.json({ error: "MCP is not configured. Set MCP_RESOURCE_URL and configure Clerk OAuth." }, { status: 503, headers: corsHeaders });
  }
  if (!process.env.CLERK_SECRET_KEY || !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) return Response.json({ error: "MCP OAuth is not configured. Set CLERK_SECRET_KEY and NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY." }, { status: 503, headers: corsHeaders });
  if (new URL(request.url).origin !== new URL(options.resourceUrl).origin) return Response.json({ error: "Use the configured MCP endpoint" }, { status: 421, headers: corsHeaders });
  // Reject unexpected origins; non-browser clients omit Origin. CORS alone is not authorization.
  const origin = request.headers.get("origin");
  const allowed = (process.env.MCP_ALLOWED_ORIGINS ?? "").split(",").map(value => value.trim()).filter(Boolean);
  if (origin && origin !== new URL(options.resourceUrl).origin && !allowed.includes(origin)) return Response.json({ error: "Origin not allowed" }, { status: 403, headers: corsHeaders });
  const response = await withClerkMcpAuth(mcpHandler, options)(request);
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(corsHeaders)) headers.set(key, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
export { handle as GET, handle as POST, handle as DELETE };
export function OPTIONS() { return new Response(null, { status: 204, headers: corsHeaders }); }
