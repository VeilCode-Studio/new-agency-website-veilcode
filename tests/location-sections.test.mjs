import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";

const target = resolve("node_modules/.cache/location-sections-test.mjs");
await mkdir(resolve("node_modules/.cache"), { recursive: true });
const bundled = await build({
  stdin: { contents: `export * from './lib/locations/schema'; export * from './lib/locations/sections'; export * from './lib/locations/rich-text'; export * from './constants/locations'; export * from './app/(client)/locations/location-content';`, resolveDir: process.cwd(), loader: "tsx" },
  bundle: true, packages: "external", platform: "node", format: "esm", write: false, jsx: "automatic",
  plugins: [{ name: "isolated-renderer", setup(builder) {
    builder.onLoad({ filter: /\.module\.css$/ }, () => ({ contents: `export default new Proxy({}, {get: (_, key) => String(key)});`, loader: "js" }));
    builder.onResolve({ filter: /^react$/ }, args => args.namespace === "fixture" ? { path: "react", external: true } : undefined);
    builder.onResolve({ filter: /^server-only$/ }, () => ({ path: "empty", namespace: "fixture" }));
    builder.onResolve({ filter: /^next\/(link|image)$/ }, args => ({ path: args.path, namespace: "fixture" }));
    builder.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({ contents: args.path === "empty" ? "" : `import React from 'react'; export default function Element({children,fill,fetchPriority,loading,prefetch,...props}) { return React.createElement('${args.path.endsWith('image') ? 'img' : 'a'}',props,children); }` }));
    builder.onLoad({ filter: /queries[\\/]index\.ts$|queries\.ts$/ }, () => ({ contents: `export async function getPublishedServices(){return []} export async function getAllProjects(){return []} export async function getPublishedSeoPages(){return []}` }));
    builder.onLoad({ filter: /lib[\\/]locations[\\/]read\.ts$/ }, () => ({ contents: `export async function getLiveLocations(){return []} export function locationLanguages(){return {}}` }));
    builder.onLoad({ filter: /components[\\/]pricing[\\/]WebsitePricing\.tsx$/ }, () => ({ contents: `import React from 'react'; export function WebsitePricing(){return React.createElement('section',{},'Shared website pricing')}` }));
    builder.onLoad({ filter: /DataRecoveryNotice\.tsx$/ }, () => ({ contents: `export function DataRecoveryNotice(){return null}` }));
  } }],
});
await writeFile(target, bundled.outputFiles[0].text);
const rendererExports = await import(pathToFileURL(target).href);
await unlink(target);
const { locationContent, locationDraft, validateLocationSections, getLocationSections, locationRichHtml, getLocationMarket, LocationContentView } = rendererExports;
const fixture = () => locationContent.parse({ ...getLocationMarket("uganda"), countryCode: "UG" });
const render = async content => renderToStaticMarkup(await LocationContentView({ path: "uganda", content }));

test("opening an original page preserves its content and original layout remains valid", async () => {
  const content = fixture();
  assert.equal(content.sections, undefined);
  const before = JSON.stringify(content);
  const sections = getLocationSections(content);
  assert.equal(JSON.stringify(content), before);
  const original = await render(content);
  const composed = await render({ ...content, sections });
  const visibleText = html => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  assert.equal(visibleText(original), visibleText(composed));
  assert.equal((composed.match(/<h1[ >]/g) ?? []).length, 1);
  assert.match(composed, /Shared website pricing/);
});

test("composition publishes section order and excludes hidden and removed sections", async () => {
  const content = locationContent.parse({ ...fixture(), sections: [
    { id: "second", type: "rich-text", title: "Second story", html: "<p>Local expertise</p>" },
    { id: "hidden", type: "quote", quote: "Should not appear", attribution: "Hidden customer", hidden: true },
    { id: "first", type: "cta", title: "First story", ctaLabel: "Contact us", ctaHref: "/contact", tone: "dark" },
  ] });
  validateLocationSections(content);
  const html = await render(content);
  assert.ok(html.indexOf("Second story") < html.indexOf("First story"));
  assert.doesNotMatch(html, /Hidden customer|Should not appear|Shared website pricing/);
  assert.match(html, /href="\/contact"/);
  assert.match(html, /tone-dark/);
  assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1);
});

test("original section copies have independent content and unique heading IDs", async () => {
  const html = await render({ ...fixture(), sections: [
    { id: "service-one", type: "existing", source: "services", content: { servicesTitle: "First services" } },
    { id: "service-two", type: "existing", source: "services", content: { servicesTitle: "Second services" } },
  ] });
  assert.match(html, /First services/); assert.match(html, /Second services/);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
});

test("drafts allow unfinished sections while publishing checks visible content and images", () => {
  const unfinished = { id: "draft", type: "split", title: "", image: "/assets/example.webp" };
  const draft = locationDraft.parse({ ...fixture(), sections: [unfinished] });
  assert.throws(() => validateLocationSections(draft), /heading/);
  assert.throws(() => validateLocationSections({ ...draft, sections: [{ ...unfinished, title: "Our studio" }] }), /alternative text/);
  assert.doesNotThrow(() => validateLocationSections({ ...draft, sections: [{ ...unfinished, hidden: true }] }));
  assert.doesNotThrow(() => validateLocationSections(locationContent.parse({ ...fixture(), pricingContext: "", ctaCopy: "", ctaLabel: "", sections: [{ id: "new", type: "rich-text", title: "Local story", html: "<p>Useful details</p>" }] })));
  assert.throws(() => validateLocationSections(locationContent.parse({ ...fixture(), pricingContext: "", sections: [{ id: "delivery", type: "existing", source: "delivery" }] })), /delivery introduction/);
});

test("section inputs reject unsafe URLs, duplicates, arbitrary styles and excessive sections", () => {
  const section = { id: "safe", type: "cta", title: "Contact", ctaLabel: "Go", ctaHref: "javascript:alert(1)" };
  assert.equal(locationDraft.safeParse({ ...fixture(), sections: [section] }).success, false);
  const safe = { ...section, ctaHref: "/contact" };
  assert.equal(locationDraft.safeParse({ ...fixture(), sections: [safe, safe] }).success, false);
  assert.equal(locationDraft.safeParse({ ...fixture(), sections: [{ ...safe, tone: "url(evil)" }] }).success, false);
  assert.equal(locationDraft.safeParse({ ...fixture(), sections: Array.from({ length: 41 }, (_, index) => ({ ...safe, id: "section-" + index })) }).success, false);
  assert.equal(locationDraft.safeParse({ ...fixture(), sections: [{ ...safe, type: "script" }] }).success, false);
});

test("rich sections render useful HTML without scripts, heading injection or event handlers", async () => {
  const html = locationRichHtml('<h1>Injected heading</h1><script>alert(1)</script><p onclick="evil()"><strong>Real content</strong> <a href="javascript:evil()">bad link</a></p>');
  assert.doesNotMatch(html, /<h1|<script|onclick|javascript:/);
  assert.match(html, /<strong>Real content<\/strong>/);
  const page = await render({ ...fixture(), sections: [{ id: "rich", type: "rich-text", title: "Local story", html }] });
  assert.match(page, /<strong>Real content<\/strong>/);
  assert.equal((page.match(/<h1[ >]/g) ?? []).length, 1);
});

test("all section types render semantic content and responsive images", async () => {
  const content = locationContent.parse({ ...fixture(), heroLayout: "editorial", sections: [
    { id: "split", type: "split", title: "Our studio", image: "/assets/studio.webp", imageAlt: "Our actual workspace", imageSide: "left" },
    { id: "steps", type: "cards", title: "Our process", layout: "steps", items: [{ title: "Discover", body: "Talk about your business", href: "/start" }] },
    { id: "stats", type: "stats", title: "Results", items: [{ value: "10", label: "Projects", detail: "Completed locally" }] },
    { id: "quote", type: "quote", quote: "A great collaboration", attribution: "Customer", role: "Founder" },
    { id: "faq", type: "faq", title: "Questions", items: [{ question: "How do we begin?", answer: "Contact the studio." }] },
  ] });
  validateLocationSections(content);
  const html = await render(content);
  assert.match(html, /location-hero-editorial/);
  assert.match(html, /<dl/); assert.match(html, /<blockquote/); assert.match(html, /<details/); assert.match(html, /<summary/);
  assert.match(html, /alt="Our actual workspace"/);
  assert.match(html, /width="1000"/); assert.match(html, /height="800"/);
  assert.doesNotMatch(html, /FAQPage/);
});
