import { requireAdmin } from "@/lib/auth/admin";
import { agentDashboard } from "@/lib/mcp/control";
import { PageHeader } from "@/components/admin/PageHeader";
import { McpControls } from "@/components/admin/mcp/McpControls";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function McpPage() {
  const owner = await requireAdmin();
  let dashboard;
  try { dashboard = await agentDashboard(); } catch {
    return <><PageHeader title="Agent access" description="Manage website MCP permissions and connections." /><p role="alert" className="rounded-xl border border-line p-5 text-ink">Agent controls could not be loaded. MCP tools fail closed when controls cannot be read. Apply the MCP database migration and refresh this page.</p></>;
  }
  const endpoint = process.env.MCP_RESOURCE_URL;
  return (
    <>
      <PageHeader title="Agent access" description="Full website administration for your connected AI agents, with owner-controlled permissions." />
      <div className="max-w-4xl space-y-6">
        <Card className="border border-line bg-surface/40 text-ink ring-0"><CardHeader><CardTitle><h2>Connect your client</h2></CardTitle></CardHeader><CardContent className="space-y-3 text-sm">
          <p>Add this remote MCP URL to ChatGPT, Codex, Claude, Claude Code, or an MCP-capable Gemini client. Authorize with a website admin account.</p>
          <code className="block break-all rounded-lg bg-page p-3">{endpoint || "Set MCP_RESOURCE_URL to your HTTPS /mcp endpoint"}</code>
          <p className="text-ink-muted">The Clerk OAuth instance must have this resource URL configured, audience claims enabled, and client registration enabled for your chosen clients. See docs/mcp.md for setup.</p>
        </CardContent></Card>
        <McpControls initialPolicy={dashboard.policy} revision={dashboard.revision} owner={owner.isBootstrap} connections={dashboard.connections.map(connection => ({ ...connection, lastSeenAt: connection.lastSeenAt.toISOString() }))} />
        <Card className="border border-line bg-surface/40 text-ink ring-0"><CardHeader><CardTitle><h2>Recent agent changes</h2></CardTitle></CardHeader><CardContent>
          <p className="mb-4 text-sm text-ink-muted">Latest 50 started mutations. Permission denials are excluded. Logs show tool names, record IDs and status, without prompts, tokens, email bodies or uploaded bytes.</p>
          {!dashboard.activity.length && <p className="text-sm text-ink-muted">No changes recorded.</p>}
          <ol className="space-y-3">{dashboard.activity.map(event => <li key={event.id} className="rounded-lg border border-line p-3 text-sm">
            <p className="flex flex-wrap justify-between gap-2"><span className="font-mono">{event.tool}</span><span>{event.status}</span></p>
            <p className="mt-1 break-all text-xs text-ink-muted">{dashboard.connections.find(connection => connection.id === event.connectionId)?.email ?? event.connectionId}</p>
            {event.result?.id !== undefined && <p className="mt-1 text-xs text-ink-muted">Record: {String(event.result.id)}</p>}
            <time className="mt-1 block text-xs text-ink-muted" dateTime={event.createdAt.toISOString()}>{event.createdAt.toISOString().replace("T", " ").replace(".000Z", " UTC")}</time>
          </li>)}</ol>
        </CardContent></Card>
      </div>
    </>
  );
}
