import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

test("HTTP boundary fails closed on configuration errors and rejects unexpected hosts/origins", async () => {
  const target = resolve("node_modules/.cache/veilcode-mcp-route.mjs");
  await mkdir(resolve("node_modules/.cache"), { recursive: true });
  const built = await build({ entryPoints: ["app/mcp/route.ts"], bundle: true, packages: "external", platform: "node", format: "esm", write: false, plugins: [{ name: "http-boundary-fixture", setup(builder) {
    builder.onResolve({ filter: /^(server-only|@clerk\/mcp-tools\/next|@\/lib\/mcp\/server)$/ }, args => ({ path: args.path, namespace: "fixture" }));
    builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({ contents: path === "server-only" ? "" : path === "@/lib/mcp/server" ? "export const mcpHandler = async () => Response.json({ test: true });" : "export const withClerkMcpAuth = (handler, options) => { globalThis.__mcpAuthOptions = options; return handler; };" }));
  } }] });
  await writeFile(target, built.outputFiles[0].contents);
  const keys = ["MCP_RESOURCE_URL", "MCP_ALLOWED_ORIGINS", "CLERK_SECRET_KEY", "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY"];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  try {
    const route = await import(pathToFileURL(target).href);
    delete process.env.MCP_RESOURCE_URL;
    assert.equal((await route.GET(new Request("https://website.example/mcp"))).status, 503);
    process.env.MCP_RESOURCE_URL = "https://website.example/mcp";
    delete process.env.CLERK_SECRET_KEY;
    assert.equal((await route.GET(new Request("https://website.example/mcp"))).status, 503);
    process.env.CLERK_SECRET_KEY = "test-only-not-a-real-key";
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "test-only-not-a-real-key";
    assert.equal((await route.GET(new Request("https://wrong.example/mcp"))).status, 421);
    assert.equal((await route.GET(new Request("https://website.example/mcp", { headers: { Origin: "https://untrusted.example" } }))).status, 403);
    process.env.MCP_ALLOWED_ORIGINS = "https://inspector.example";
    const allowed = await route.GET(new Request("https://website.example/mcp", { headers: { Origin: "https://inspector.example" } }));
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get("cache-control"), "no-store");
    assert.match(allowed.headers.get("access-control-expose-headers"), /WWW-Authenticate/);
    assert.deepEqual(globalThis.__mcpAuthOptions, { resourceUrl: "https://website.example/mcp", requiredScopes: ["profile"], discoverable: false });
    assert.equal(route.OPTIONS().status, 204);
    for (const invalid of ["http://remote.example/mcp", "https://website.example/mcp/", "https://website.example/mcp?x=1", "https://user:pass@website.example/mcp"]) {
      process.env.MCP_RESOURCE_URL = invalid;
      assert.equal((await route.GET(new Request("https://website.example/mcp"))).status, 503);
    }
  } finally {
    delete globalThis.__mcpAuthOptions;
    for (const key of keys) { if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key]; }
    await unlink(target);
  }
});
