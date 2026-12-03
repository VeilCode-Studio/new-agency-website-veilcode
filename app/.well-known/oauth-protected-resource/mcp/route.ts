import { metadataCorsHandler, protectedResourceMetadataHandler } from "@clerk/mcp-tools/next";
import { getMcpAuthOptions } from "@/lib/mcp/config";

export const dynamic = "force-dynamic";
export function GET(request: Request) {
  try { return protectedResourceMetadataHandler(getMcpAuthOptions())(request); }
  catch { return Response.json({ error: "MCP is not configured" }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
}
export const OPTIONS = metadataCorsHandler();
