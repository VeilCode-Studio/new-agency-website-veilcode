import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

test("mutation ledger blocks duplicate/concurrent side effects and unsafe retries", async () => {
  const target = resolve("node_modules/.cache/veilcode-mcp-operations.mjs");
  await mkdir(resolve("node_modules/.cache"), { recursive: true });
  const built = await build({ entryPoints: ["lib/mcp/operations.ts"], bundle: true, packages: "external", platform: "node", format: "esm", write: false, plugins: [{ name: "ledger-fixture", setup(builder) {
    builder.onResolve({ filter: /^(server-only|drizzle-orm|@\/db\/drizzle|@\/db\/schema)$/ }, args => ({ path: args.path, namespace: "fixture" }));
    builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({ contents: path === "server-only" ? "" : path === "drizzle-orm" ? "export const eq = (_, id) => id;" : path === "@/db/schema" ? "export const mcpOperations = { id: 'id' };" : `
      const records = new Map();
      export const db = {
        insert: () => ({ values: data => ({ onConflictDoNothing: () => ({ returning: async () => {
          if (records.has(data.id)) return [];
          records.set(data.id, { ...data }); return [data];
        } }) }) }),
        select: () => ({ from: () => ({ where: async id => records.has(id) ? [records.get(id)] : [] }) }),
        update: () => ({ set: data => ({ where: async id => { Object.assign(records.get(id), data); } }) }),
      };
    ` }));
  } }] });
  await writeFile(target, built.outputFiles[0].contents);
  try {
    const { runMutation, stableJson } = await import(pathToFileURL(target).href);
    assert.equal(stableJson({ b: 2, a: [1, 2] }), stableJson({ a: [1, 2], b: 2 }));
    let calls = 0;
    const action = async () => { calls++; return { id: 42 }; };
    assert.deepEqual(await runMutation("connection", "create", "key-one", { title: "A" }, action), { id: 42 });
    assert.deepEqual(await runMutation("connection", "create", "key-one", { title: "A" }, action), { id: 42, replayed: true });
    assert.equal(calls, 1);
    await assert.rejects(runMutation("connection", "create", "key-one", { title: "B" }, action), /different operation/);
    await assert.rejects(runMutation("connection", "delete", "key-one", { title: "A" }, action), /different operation/);
    let finish;
    const gate = new Promise(resolve => { finish = resolve; });
    const first = runMutation("connection", "send", "concurrent", {}, async () => { calls++; await gate; return { sent: 50 }; });
    await new Promise(resolve => setImmediate(resolve));
    await assert.rejects(runMutation("connection", "send", "concurrent", {}, action), /already started/);
    finish();
    assert.deepEqual(await first, { sent: 50 });
    await assert.rejects(runMutation("connection", "upload", "failure", {}, async () => { throw new Error("provider timeout"); }), /provider timeout/);
    await assert.rejects(runMutation("connection", "upload", "failure", {}, action), /already started/);
    assert.equal(calls, 2);
    // The same request key on another independently authorized client is distinct.
    await runMutation("other-connection", "create", "key-one", { title: "A" }, action);
    assert.equal(calls, 3);
  } finally { await unlink(target); }
});
