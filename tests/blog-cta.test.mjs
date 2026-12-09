import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdir, writeFile, unlink, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const target = resolve("node_modules/.cache/blog-cta-test.mjs");
const bundle = await build({ stdin: { contents: `export { ArticleBody } from './app/(client)/blog/[slug]/ArticleBody'; export {blogPostInputSchema} from './lib/blog/validation'; export {parseBlogJsonForForm} from './lib/blog/importJson';`, resolveDir: process.cwd() }, bundle: true, packages: "external", platform: "node", format: "esm", write: false, jsx: "automatic", plugins: [{ name: "isolated-blog-render", setup(b) {
  b.onLoad({ filter: /\.module\.css$/ }, () => ({ contents: `export default {body:'article-body',cta:'article-cta',ctaTitle:'cta-title',ctaDescription:'cta-description',ctaLink:'cta-link',secondary:'secondary'};`, loader: "js" }));
  b.onLoad({ filter: /DataVisualizations\.tsx$/ }, () => ({ contents: `export function ArticleChart(){return null} export function ArticleStatGrid(){return null}` }));
} }] });
await mkdir(resolve("node_modules/.cache"), { recursive: true });
await writeFile(target, bundle.outputFiles[0].text);
const { ArticleBody, blogPostInputSchema, parseBlogJsonForForm } = await import(pathToFileURL(target).href);
await unlink(target);
const schema = blogPostInputSchema.shape.body;
const cta = { type: "cta", title: "Is your website doing its job?", description: "A practical review of speed and visibility.", buttonLabel: "Request a website review", href: "/contact", variant: "primary" };

test("CTA schema accepts deliberate actions and rejects unsafe/empty destinations and labels", () => {
  assert.equal(schema.safeParse([cta]).success, true);
  assert.equal(schema.safeParse([{ ...cta, variant: "secondary", href: "https://example.com/review" }]).success, true);
  for (const href of ["", "javascript:alert(1)", "//example.com", "/\\evil", "data:text/html,evil", "https://example.com/path with spaces"]) assert.equal(schema.safeParse([{ ...cta, href }]).success, false, href);
  assert.equal(schema.safeParse([{ ...cta, buttonLabel: " " }]).success, false);
  assert.equal(schema.safeParse([{ ...cta, title: " " }]).success, false);
  assert.equal(schema.safeParse([{ ...cta, variant: "fake-css" }]).success, false);
});

test("CTA renders a native link with its exact destination, descriptive label and decorative arrow", () => {
  const html = renderToStaticMarkup(React.createElement(ArticleBody, { blocks: [cta] }));
  assert.match(html, /<h2[^>]*>Is your website doing its job\?<\/h2>/);
  assert.match(html, /<a[^>]*href="\/contact"/);
  assert.match(html, /data-article-cta-link/);
  assert.match(html, /Request a website review/);
  assert.match(html, /aria-hidden="true"/);
  assert.doesNotMatch(html, /<button|role="button"|tabindex|onclick/);
  assert.ok(html.indexOf('A practical review') < html.indexOf('href="/contact"'));
});

test("CTA fields render as text; older callout and inline link content remains intact", () => {
  const html = renderToStaticMarkup(React.createElement(ArticleBody, { blocks: [
    { type: "callout", variant: "tip", html: '<a href="/services">Our services</a>' },
    { type: "p", html: '<a href="/work">Our work</a>' },
    { ...cta, title: "<script>alert(1)</script>", description: "<img src=x onerror=evil()>", buttonLabel: "<b>Review</b>", variant: "secondary" },
  ] }));
  assert.match(html, /article-body/);
  assert.match(html, /href="\/services"/); assert.match(html, /href="\/work"/);
  assert.match(html, /&lt;script&gt;/); assert.match(html, /&lt;img/); assert.match(html, /&lt;b&gt;Review/);
  assert.doesNotMatch(html, /<script|<img src=x/);
  assert.match(html, /secondary/);
});

test("article link and CTA styles cover mobile targets, focus, themes and forced colors", async () => {
  const css = await readFile("app/(client)/blog/[slug]/article-body.module.css", "utf8");
  assert.match(css, /a:not\(\[data-article-cta-link\]\)/);
  assert.match(css, /text-decoration: underline/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /min-block-size: 48px/);
  assert.match(css, /max-width: 480px/);
  assert.match(css, /forced-colors: active/);
  assert.match(css, /var\(--color-ink\)/);
});

test("blog JSON import/export preserves the structured CTA and its destination", () => {
  const data = {
    slug: "review-your-website", title: "Website review", excerpt: "A useful guide", category: "Engineering", tags: [], featured: false,
    publishedAt: "2026-12-09", readTime: "3 min", heroAlt: "", heroSrc: null, toc: [], relatedSlugs: [], published: false,
    classes: { accent: "text-brand", dimBg: "bg-brand-dim", border: "border-brand-border" },
    author: { name: "Author", role: "Engineer", initials: "A", bio: "", linkedin: "", twitter: "", accent: "text-brand", dimBg: "bg-brand-dim", border: "border-brand-border" },
    body: [{ type: "p", html: "Useful article content." }, cta],
  };
  const imported = parseBlogJsonForForm(JSON.stringify(data));
  assert.equal(imported.ok, true);
  assert.deepEqual(imported.data.body, data.body);
  assert.equal(parseBlogJsonForForm(JSON.stringify({ ...data, body: [{ ...cta, href: "javascript:evil()" }] })).ok, false);
});
