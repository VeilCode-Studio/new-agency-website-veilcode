import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_POLICY, parsePolicy, checkPolicy, mutationCapabilities } from "../lib/mcp/policy.ts";
import { cleanRichText, contentSchemas } from "../lib/mcp/schemas.ts";

test("full access is available by default, with independent owner capability switches", () => {
  const policy = parsePolicy(undefined);
  assert.equal(policy.enabled, true);
  assert.ok(Object.values(policy.capabilities).every(Boolean));
  policy.capabilities.publish = false;
  assert.equal(DEFAULT_POLICY.capabilities.publish, true);
  assert.doesNotThrow(() => checkPolicy(policy, true, ["content"]));
  assert.throws(() => checkPolicy(policy, true, ["content", "publish"]), /disabled the publish/);
});

test("master disable and connection revocation block already-authorized clients", () => {
  const policy = parsePolicy(undefined);
  assert.doesNotThrow(() => checkPolicy(policy, true, ["send"]));
  assert.throws(() => checkPolicy(policy, false, ["send"]), /connection is disabled/);
  policy.enabled = false;
  assert.throws(() => checkPolicy(policy, true, []), /MCP access is disabled/);
});

test("malformed saved controls never silently restore full access", () => {
  for (const value of ["not-json", "null", "{}", '{"enabled":true,"capabilities":{}}']) {
    assert.throws(() => parsePolicy(value));
  }
});

test("editing, unpublishing and deleting live pages cannot bypass the publishing switch", () => {
  assert.deepEqual(mutationCapabilities("blogs", "update", true, false), ["content", "publish"]);
  assert.deepEqual(mutationCapabilities("projects", "delete", true), ["content", "delete", "publish"]);
  assert.deepEqual(mutationCapabilities("services", "create", false, true), ["content", "publish"]);
  assert.deepEqual(mutationCapabilities("seo_pages", "update", false, false), ["content"]);
  assert.deepEqual(mutationCapabilities("inquiries", "delete"), ["inquiries", "delete"]);
  assert.deepEqual(mutationCapabilities("campaigns", "update"), ["campaigns"]);
  assert.deepEqual(mutationCapabilities("testimonials", "create"), ["content", "publish"]);
});

test("rich-text sanitation blocks executable paragraphs and article lists while preserving safe formatting", () => {
  const date = new Date("2026-12-03T00:00:00Z");
  const result = cleanRichText({ publishedAt: date, body: [
    { type: "p", html: '<strong>Safe</strong><script>alert(1)</script><a href="javascript:alert(1)">link</a>' },
    { type: "ul", items: ['<img src=x onerror=alert(1)>Hello <em>world</em>'] },
  ] });
  assert.equal(result.publishedAt, date);
  assert.equal(result.body[0].html, "<strong>Safe</strong><a>link</a>");
  assert.equal(result.body[1].items[0], "Hello <em>world</em>");
});

test("content schemas reject unknown resources, invalid addresses and unsafe action URLs", () => {
  assert.equal(contentSchemas.subscribers.safeParse({ email: "bad", subscribed: true }).success, false);
  assert.equal(contentSchemas.subscribers.parse({ email: "reader@example.com" }).subscribed, false);
  assert.equal(contentSchemas.campaigns.safeParse({ subject: "News", type: "custom", body: [{ type: "button", label: "Click", url: "javascript:alert(1)", align: "left" }] }).success, false);
  assert.equal(contentSchemas.testimonials.safeParse({ name: "A", role: "B", company: "C", quote: "D", avatar: "//evil.test/image.png" }).success, false);
});
