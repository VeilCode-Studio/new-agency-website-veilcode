import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

test("location deletion requires admin access, exact typed confirmation, acknowledgement, revision and a fresh permission check", async () => {
  const state = { authorized: true, checks: 0, writes: [], error: "", revoke: false };
  globalThis.__locationDeleteTest = state;
  const stubs = {
    "@/lib/auth/admin": `export async function requireAdmin(){const s=globalThis.__locationDeleteTest;s.checks++;if(!s.authorized)throw Error('Unauthorized');}`,
    "next/navigation": `export function redirect(path){throw Error('REDIRECT:'+path);}`,
    "@/lib/locations/write": `export async function writeLocation(input,authorize){const s=globalThis.__locationDeleteTest;if(s.error)throw Error(s.error);if(s.revoke)s.authorized=false;await authorize(true);s.writes.push(input);}`,
  };
  const bundle = await build({ entryPoints: ["app/(admin)/admin/locations/actions.ts"], bundle: true, packages: "external", platform: "node", format: "esm", write: false, plugins: [{ name: "isolated-location-deletion", setup(b) {
    b.onResolve({ filter: /.*/ }, args => Object.hasOwn(stubs, args.path) ? { path: args.path, namespace: "fixture" } : undefined);
    b.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({ contents: stubs[args.path] }));
  } }] });
  const target = resolve("node_modules/.cache/location-delete-test.mjs");
  await mkdir(resolve("node_modules/.cache"), { recursive: true });
  await writeFile(target, bundle.outputFiles[0].text);
  try {
    const { deleteLocationPage } = await import(pathToFileURL(target).href);
    const form = (values = {}) => { const data = new FormData(); for (const [key, value] of Object.entries({ stage: "confirmed", confirmation: "/locations/uganda", acknowledge: "yes", ...values })) data.set(key, value); return data; };
    const call = (data, path = "uganda", revision = 3) => deleteLocationPage(path, revision, { error: "" }, data);
    state.authorized = false;
    await assert.rejects(call(form()), /Unauthorized/);
    state.authorized = true;
    for (const input of [{ stage: "review" }, { confirmation: "uganda" }, { confirmation: "/locations/Uganda" }, { acknowledge: "" }]) assert.match((await call(form(input))).error, /confirmation/);
    assert.match((await call(form(), "../bad")).error, /Reload/);
    assert.match((await call(form(), "uganda", 0)).error, /Reload/);
    assert.equal(state.writes.length, 0);
    state.error = "Location changed or has child cities. Read it again before deleting.";
    assert.match((await call(form())).error, /changed or has child cities/);
    assert.equal(state.writes.length, 0);
    state.error = "postgres connection secret-key query: sensitive data";
    assert.equal((await call(form())).error, "The location could not be deleted. Try again.");
    state.error = ""; state.revoke = true;
    assert.match((await call(form())).error, /Unauthorized/);
    assert.equal(state.writes.length, 0);
    state.revoke = false; state.authorized = true;
    await assert.rejects(call(form()), /REDIRECT:\/admin\/locations\?deleted=yes/);
    assert.deepEqual(state.writes, [{ path: "uganda", revision: 3, intent: "delete", confirmedOriginalDelete: true }]);
  } finally { await unlink(target); delete globalThis.__locationDeleteTest; }
});
