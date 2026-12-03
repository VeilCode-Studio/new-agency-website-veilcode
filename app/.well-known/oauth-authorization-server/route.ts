import { authorizationServerMetadataHandler, metadataCorsHandler } from "@clerk/mcp-tools/next";

export const dynamic = "force-dynamic";
export async function GET() { return authorizationServerMetadataHandler()(); }
export const OPTIONS = metadataCorsHandler();
