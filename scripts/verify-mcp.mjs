import assert from "node:assert/strict";

// Read-only smoke checks. No auth token, writes, email sends or uploads.
const base = process.env.MCP_SMOKE_URL || "http://localhost:3107";
const endpoint = new URL("/mcp", base).href;
const response = await fetch(endpoint, { headers: { Accept: "application/json, text/event-stream" } });
assert.equal(response.status, 401, "Configured MCP endpoint must challenge anonymous requests");
assert.match(response.headers.get("www-authenticate") || "", /resource_metadata=/);
assert.equal(response.headers.get("cache-control"), "no-store");
assert.match(response.headers.get("access-control-expose-headers") || "", /WWW-Authenticate/);
const metadata = await fetch(new URL("/.well-known/oauth-protected-resource/mcp", base));
assert.equal(metadata.status, 200);
const resource = await metadata.json();
assert.equal(resource.resource, endpoint);
assert.ok(resource.authorization_servers.length > 0);
const deniedOrigin = await fetch(endpoint, { headers: { Origin: "https://untrusted-mcp-origin.invalid" } });
assert.equal(deniedOrigin.status, 403);
const initialize = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "unauthorized-smoke-test", version: "1.0.0" } } }) });
assert.equal(initialize.status, 401);
const preflight = await fetch(endpoint, { method: "OPTIONS" });
assert.equal(preflight.status, 204);
const home = await fetch(base);
assert.equal(home.status, 200);
assert.ok(!(await home.text()).includes("Enable website MCP"));
console.log("Verified OAuth challenge/discovery, origin rejection, anonymous initialization rejection, CORS preflight, and public homepage availability.");
