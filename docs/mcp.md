# VeilCode website MCP

The website exposes an authenticated Streamable HTTP MCP endpoint at `/mcp`. The implementation serves ChatGPT, Codex, Claude, Claude Code and other remote MCP clients, including MCP-capable Gemini clients. Client availability depends on the product, plan and enabled connector features; the ordinary Gemini chat interface is not assumed to accept arbitrary MCP URLs.

## Activate

1. Apply the tracked migrations using `npx drizzle-kit migrate` against the intended database. Migration `0007_mcp_agent_access.sql` adds only `mcp_connections` and `mcp_operations`; existing `app_settings` is reused. Back up the target database as usual. The repository's earlier hand-written migrations were absent from the old Drizzle snapshot; the new snapshot brings those definitions forward without recreating their tables.
2. Set `MCP_RESOURCE_URL=https://www.veilcode.studio/mcp` in the production environment, or `http://localhost:3000/mcp` for local development. Use the exact URL without a trailing slash. `CLERK_SECRET_KEY` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` are both required; a publishable key alone cannot authenticate agent requests. Keep the existing Neon, Cloudinary and Resend environment variables. `FRONTEND_URL` must be set for newsletter sending.
3. In the matching Clerk instance, open **Agents → MCP servers**, add that exact resource URL, enable audience claims and allow the OAuth clients you intend to connect. Public-client metadata/dynamic registration settings depend on your client. Require PKCE. Use the current [Clerk MCP setup guide](https://clerk.com/docs/nextjs/guides/ai/mcp/build-mcp-server).
4. Set `ADMIN_EMAILS` to the owner email address(es). These owners alone can change MCP controls. Every connecting agent must sign in as a website admin with a verified primary email. Agents do not receive database, email-provider or Cloudinary credentials.
5. Deploy the website. Open `/admin/mcp`, check the endpoint and controls, then add the remote URL in each client and complete Clerk sign-in/consent. Call `get_connection` to verify the account and effective capabilities.
6. If a browser-based MCP client sends an `Origin` header, add its exact origin to comma-separated `MCP_ALLOWED_ORIGINS`. Same-origin is allowed; requests without Origin remain supported. Do not use wildcard origins in this list. OAuth discovery routes remain public.

Changing deployment variables or Clerk settings is an activation step. Building the code does not configure OAuth in Clerk or apply database migrations automatically.

## Clients

- **ChatGPT:** add the deployed `/mcp` URL as a custom remote connector/app where developer mode and custom MCP are supported, then complete OAuth.
- **Codex:** `codex mcp add veilcode --url https://www.veilcode.studio/mcp`, then `codex mcp login veilcode`.
- **Claude:** add the deployed URL through custom connectors where available, then sign in.
- **Claude Code:** `claude mcp add --transport http veilcode https://www.veilcode.studio/mcp`, then authenticate through `/mcp` in Claude Code.
- **Gemini CLI or another MCP-capable Gemini client:** configure an HTTP MCP server using that URL and complete the client's OAuth flow. Follow the installed client's current documentation.

OAuth discovery: `/.well-known/oauth-protected-resource/mcp`; compatibility metadata: `/.well-known/oauth-authorization-server`. `/mcp` is deliberately outside Clerk browser-session middleware, so unauthenticated requests receive a bearer challenge rather than a sign-in HTML redirect. Missing MCP configuration returns 503 without starting a database operation.

## Owner controls

The **Agent Access** admin page provides:

- A master switch blocking all tool calls, including existing connections.
- Independent switches for content editing, publishing, deletion, inquiries, subscribers, campaign editing, newsletter sending, media, team access and chatbot settings.
- Per-connection disabling, keyed by OAuth client and authorizing account.
- The latest 50 mutation attempts with their status and account; the database retains the operation ledger for retry protection.

Full access is the initial policy, as requested. Newly authenticated admin/client pairs inherit it. Disabled clients remain disabled when they reconnect with the same account/client identity. To stop every client, use the master switch. To revoke the OAuth grant itself, also revoke it in Clerk. Agents cannot change MCP policy or re-enable their own connection through any tool. A policy/DB read failure blocks calls.

Controls are checked for each call and immediately before mutations. Newsletter sending rechecks before each batch of up to 50 recipients. Turning a switch off blocks subsequent operations but cannot reverse already committed changes or cancel a provider request already in flight.

## Tools

`get_connection`, `list_records`, `get_record`, `get_content_schema`, `create_record`, `update_record`, `delete_record`, `manage_team_access`, `set_chatbot_enabled`, `upload_image`, `delete_image`, `send_campaign`.

Record resources: `blogs`, `projects`, `services`, `seo_pages`, `testimonials`, `careers`, `inquiries`, `subscribers`, `campaigns`. Lists return summaries, at most 50 per request; use `get_record` for content bodies. JSON schemas are discoverable through `get_content_schema`; rich content reuses the existing CMS validators and strips executable HTML. Unknown write fields are discarded by the schemas. New publishable content defaults to drafts.

Country and city pages in the Locations CMS have dedicated tools: `get_location_schema`, `list_locations`, `get_location`, `create_location`, `update_location`, `publish_location`, `unpublish_location`, and `delete_location`. These manage `/locations/` pages, separate from `seo_pages`. Paths use `country` or `country/city` and cannot be renamed. Creation saves a private draft. Updates merge draft fields, replacing arrays in full. Read `get_location` and supply its `revision` as `expectedRevision` before each subsequent mutation. Publication validates the full saved draft, requires Publishing, and refreshes public pages and sitemap. Original countries are protected from removal, and a country with child cities cannot be deleted. All clients using the shared endpoint receive the same tools after refreshing their tool list.

Updating, unpublishing or deleting live content requires Publishing as well as the resource capability. Updates and deletes require the record's latest `updatedAt` when that field exists, checked again in the SQL write. Mutations require a unique `requestKey`; repeating an identical successful request returns its prior result. Keys cannot be reused for another change. Failed/in-progress operations require inspection, because a network failure does not prove no change occurred. Operation results contain IDs/counts, not record bodies, uploaded bytes or credentials.

Newsletter subscriber records can be created unconfirmed or unsubscribed; new opt-ins use the website's existing confirmation flow. Confirmation tokens are never returned. Draft campaigns can be edited/deleted, and `send_campaign` atomically claims the exact current draft. It sends real emails to confirmed subscribers, with unsubscribe links and provider idempotency keys. Sending/sent/failed campaigns cannot be edited or retried via MCP. A failed or interrupted send needs manual inspection; no automated retry can duplicate earlier batches. Large mailing lists may exceed the hosting request duration: use a durable job queue before using MCP for large sends.

Image uploads accept real PNG/JPEG/WebP bytes, max 2 MiB, with a generated Cloudinary URL. This bounds request size and avoids fetching arbitrary URLs from the server. Deletion is restricted to the configured website Cloudinary folder. Team access tools cannot remove the active account or bootstrap owners.

## Performance and verification

Testimonials are immediately public, so all testimonial mutations require Publishing. Media deletion also requires Publishing because an existing page may reference the image.

MCP SDKs, OAuth handlers, database tools and HTML sanitization import `server-only` and are reachable only from MCP/admin routes. Public layouts/pages do not import them, make new control queries or load a browser MCP SDK. Controls use shadcn components only in the admin client bundle. Changes invalidate public content only after a successful mutation; the existing public cache configuration remains unchanged. No heartbeat, background polling, permanent SSE subscription or Redis service is added.

Run `node --test tests/mcp-*.test.mjs`, `npx tsc --noEmit`, `npm run lint` and `npx next build --webpack`. After a webpack production build, run `node scripts/verify-mcp-bundles.mjs` to check public bundle isolation. With a configured production server running, run `node scripts/verify-mcp.mjs` (`MCP_SMOKE_URL` overrides the default `http://localhost:3107`). These smoke checks send no authenticated requests or mutations. In the target deployment, verify OAuth sign-in with each intended client, then disable Publishing and confirm a live edit fails, disable a connection and confirm it fails, and disable MCP and confirm all its tools fail while the public site still loads. Do not run live delete or email-send checks against real records/subscribers as a smoke test.

Successful local protocol tests do not certify every vendor's hosted connector UI. End-to-end OAuth testing needs the deployed resource URL and configured Clerk instance.

# Visual location sections

The Locations tools share the same visual composition schema as the admin editor. Call `get_location_schema` and `get_location` before changing a page. `content.sections` is an ordered array of up to 40 sections. Every section needs a unique stable `id`; supported types are `existing`, `rich-text`, `split`, `cards`, `stats`, `quote`, `faq`, and `cta`. `heroLayout` accepts `studio`, `editorial`, or `centered`.

Use `update_location` to save the complete revised sections array as a private draft. Preserve all untouched sections and IDs: arrays replace entirely. Reorder by moving entries, delete by omitting an entry, duplicate with a new ID, or hide with `hidden: true`. Then use the returned revision when publishing. `existing` sections preserve the original site sections and accept optional independent `content` overrides; their `source` and editable fields are described in the schema. Omitted `sections` retains the original layout; an empty array intentionally removes all sections below the hero.

Appearance uses bounded `tone`, `spacing`, `align`, and `width` options rather than executable HTML or custom CSS. Publishing validates visible section headings, item content, link pairs, and split-image alternative text. Drafts may contain unfinished new sections. Never invent customer quotations, project outcomes, offices, or local claims. All existing owner controls, version checks, private draft/live separation, and idempotency rules still apply to ChatGPT, Claude, and Gemini.

## Blog calls to action

Use `get_content_schema` for `blogs` before editing. A prominent action uses a structured body block such as `{ "type": "cta", "title": "Ready for your next step?", "description": "Explain what the reader can expect.", "buttonLabel": "Discuss your project", "href": "/contact", "variant": "primary" }`. `variant` can be `primary` (filled) or `secondary` (outlined); it is optional, as is `description`. CTA copy is plain text. Destinations must be site paths or HTTPS URLs that match the label. Ordinary reference links remain inline HTML and receive consistent underline/focus styling, including within callouts. Do not convert every reference link into a CTA. The same block is available in the blog editor and JSON import/export; existing non-CTA blocks remain compatible. Body arrays replace entirely, so preserve all other blocks and supply the latest `expectedUpdatedAt`.
