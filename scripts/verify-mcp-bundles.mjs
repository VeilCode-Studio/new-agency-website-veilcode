import { readFile, readdir } from "node:fs/promises";
import vm from "node:vm";
import path from "node:path";
import assert from "node:assert/strict";

const root = ".next/server/app/(client)";
const files = (await readdir(root, { recursive: true })).filter(file => file.endsWith("client-reference-manifest.js"));
let checked = 0;
for (const file of files) {
  const context = {};
  vm.runInNewContext(await readFile(path.join(root, file), "utf8"), context);
  for (const manifest of Object.values(context.__RSC_MANIFEST)) {
    checked++;
    for (const [module, reference] of Object.entries(manifest.clientModules)) {
      // Next's global registry lists modules without loading them. Only
      // assigned chunks represent dependencies of this public route.
      if (/lib[\\/]mcp|components[\\/]admin[\\/]mcp|mcp-tools|sanitize-html|modelcontextprotocol/.test(module)) {
        assert.equal(reference.chunks.length, 0, `${file} loads MCP/admin code: ${module}`);
      }
    }
  }
}
assert.ok(checked > 0, "Run a webpack production build first.");
console.log(`Verified ${checked} public route manifests: no MCP or control-panel browser chunks.`);
