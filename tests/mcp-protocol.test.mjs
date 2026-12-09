import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

test("official MCP client initializes, discovers tools and receives validated results over Streamable HTTP", async () => {
  const target = resolve("node_modules/.cache/veilcode-mcp-protocol.mjs");
  await mkdir(resolve("node_modules/.cache"), { recursive: true });
  // Production protocol/registration and schemas stay real. All application I/O
  // is replaced at module boundaries: this test cannot query a live DB or send mail.
  const result = await build({ entryPoints: ["lib/mcp/server.ts"], bundle: true, packages: "external", platform: "node", format: "esm", write: false, plugins: [{
    name: "isolated-mcp-fixtures",
    setup(builder) {
      builder.onResolve({ filter: /^server-only$/ }, () => ({ path: "empty", namespace: "fixture" }));
      builder.onResolve({ filter: /^@clerk\/mcp-tools\/next$/ }, () => ({ path: "clerk", namespace: "fixture" }));
      builder.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({ contents: args.path === "empty" ? "" : "export const isClerkAuthInfo = info => info?.extra?.verifiedBy === 'clerk';" }));
      builder.onLoad({ filter: /lib[\\/]mcp[\\/]control\.ts$/ }, () => ({ contents: `
        import { DEFAULT_POLICY, checkPolicy } from './policy';
        export async function authorizeAgent(actor, required) {
          const policy = globalThis.__mcpProtocolPolicy ?? DEFAULT_POLICY;
          checkPolicy(policy, true, required);
          return { ...actor, email: 'owner@example.com', connectionId: 'test-connection', policy };
        }
      ` }));
      builder.onLoad({ filter: /lib[\\/]mcp[\\/]content\.ts$/ }, () => ({ contents: `
        import { z } from 'zod';
        export const resourceSchema = z.enum(['blogs','projects','services','seo_pages','testimonials','careers','inquiries','subscribers','campaigns']);
        export const recordIdSchema = z.union([z.number().int().positive(), z.string().min(1)]);
        export const requestKeySchema = z.string().min(8);
        export const listRecords = async (_, resource, limit, offset) => ({ records: [], resource, limit, offset });
        export const getRecord = async () => ({ id: 1 });
        export const mutateRecord = async () => ({ id: 1 });
      ` }));
      builder.onLoad({ filter: /lib[\\/]mcp[\\/]actions\.ts$/ }, () => ({ contents: "export const manageAccess = async()=>({}); export const changeChatbot = async()=>({}); export const uploadImage = async()=>({}); export const deleteImage = async()=>({}); export const sendCampaign = async()=>({});" }));
      builder.onLoad({ filter: /lib[\\/]mcp[\\/]locations\.ts$/ }, () => ({ contents: "export const listLocations = async()=>({records:[]}); export const getLocation = async()=>({path:'uganda',revision:1}); export const mutateLocation = async()=>({path:'uganda/test-city',revision:1});" }));
    },
  }] });
  await writeFile(target, result.outputFiles[0].contents);
  let client;
  try {
    const { mcpHandler } = await import(pathToFileURL(target).href);
    const auth = { token: "test-only", clientId: "test-client", scopes: ["profile"], extra: { userId: "test-owner", verifiedBy: "clerk" } };
    const transport = new StreamableHTTPClientTransport(new URL("http://localhost:3000/mcp"), {
      fetch: async (url, init) => {
        const request = new Request(url, init);
        request.auth = auth;
        return mcpHandler(request);
      },
    });
    client = new Client({ name: "veilcode-test", version: "1.0.0" });
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.equal(tools.length, 20);
    for (const name of ["get_location_schema", "list_locations", "get_location", "create_location", "update_location", "publish_location", "unpublish_location", "delete_location"]) {
      assert.ok(tools.some(tool => tool.name === name), name);
    }
    const locationSchema = await client.callTool({ name: "get_location_schema", arguments: {} });
    const locationSchemaData = JSON.parse(locationSchema.content[0].text);
    assert.equal(locationSchemaData.draft.type, "object");
    assert.equal(locationSchemaData.draft.properties.sections.type, "array");
    assert.match(locationSchemaData.composition, /Arrays replace entirely/);
    const invalidLocation = await client.callTool({ name: "create_location", arguments: { path: "../bad", content: {}, requestKey: "test-location-invalid" } });
    assert.equal(invalidLocation.isError, true);
    assert.ok(tools.some(tool => tool.name === "send_campaign" && tool.annotations.destructiveHint));
    assert.ok(!tools.some(tool => /policy|connection_enabled|sql|shell/.test(tool.name)));
    const connected = await client.callTool({ name: "get_connection", arguments: {} });
    assert.equal(JSON.parse(connected.content[0].text).email, "owner@example.com");
    const schema = await client.callTool({ name: "get_content_schema", arguments: { resource: "blogs" } });
    assert.equal(schema.isError, undefined);
    assert.equal(JSON.parse(schema.content[0].text).type, "object");
    assert.ok(JSON.parse(schema.content[0].text).properties.body.items.oneOf.some((block) => block.properties.type.const === "cta"));
    const bad = await client.callTool({ name: "list_records", arguments: { resource: "blogs", limit: 10000 } });
    assert.equal(bad.isError, true);
    const listed = await client.callTool({ name: "list_records", arguments: { resource: "projects" } });
    assert.equal(JSON.parse(listed.content[0].text).limit, 20);
    globalThis.__mcpProtocolPolicy = { enabled: false, capabilities: {} };
    const disabled = await client.callTool({ name: "get_connection", arguments: {} });
    assert.equal(disabled.isError, true);
    assert.match(disabled.content[0].text, /disabled/);
  } finally {
    delete globalThis.__mcpProtocolPolicy;
    await client?.close();
    await unlink(target);
  }
});
