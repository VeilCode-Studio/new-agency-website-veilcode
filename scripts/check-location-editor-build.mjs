import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";

// Run after `next build`. The live preview returns server-rendered Image/Link
// client references, which MUST also be registered in both editor route graphs.
for (const route of ["app/(admin)/admin/locations/page", "app/(admin)/admin/locations/[...path]/page"]) {
  const source = readFileSync(`.next/server/${route}_client-reference-manifest.js`, "utf8");
  const context = { globalThis: {} };
  vm.runInNewContext(source, context);
  const manifests = Object.values(context.globalThis.__RSC_MANIFEST);
  assert.ok(manifests.length, `${route}: missing client manifest`);
  for (const manifest of manifests) {
    const references = Object.keys(manifest.clientModules ?? {});
    assert.ok(references.some((name) => name.includes("next/dist/client/image-component.js")), `${route}: preview Image is missing`);
    assert.ok(references.some((name) => name.includes("next/dist/client/app-dir/link.js")), `${route}: preview Link is missing`);
  }
  console.log(`${route}: preview Image and Link registered`);
}
