"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CAPABILITIES, type Capability, type McpPolicy } from "@/lib/mcp/policy";
import { saveMcpPolicy, setMcpConnectionEnabled } from "@/app/(admin)/admin/mcp/actions";

type Connection = { id: string; clientId: string; email: string; enabled: boolean; lastSeenAt: string };

export function McpControls({ initialPolicy, revision: initialRevision, connections, owner }: {
  initialPolicy: McpPolicy; revision: string | null; connections: Connection[]; owner: boolean;
}) {
  const [policy, setPolicy] = useState(initialPolicy);
  const [revision, setRevision] = useState(initialRevision);
  const [connectionState, setConnectionState] = useState(connections);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const router = useRouter();

  function save(next: McpPolicy) {
    setMessage("");
    startTransition(async () => {
      try {
        const result = await saveMcpPolicy(next, revision);
        if (result.error) { setMessage(result.error); return; }
        setPolicy(next);
        setRevision(result.revision!);
        setMessage(next.enabled ? "Agent controls saved. Changes apply to subsequent tool calls." : "MCP disabled. Subsequent tool calls are blocked.");
        router.refresh();
      } catch { setMessage("Controls could not be saved. Refresh and try again."); }
    });
  }
  function toggleConnection(id: string, enabled: boolean) {
    setMessage("");
    startTransition(async () => {
      try {
        const result = await setMcpConnectionEnabled(id, enabled);
        if (result.error) { setMessage(result.error); return; }
        setConnectionState(previous => previous.map(item => item.id === id ? { ...item, enabled } : item));
        setMessage(enabled ? "Connection enabled." : "Connection disabled. Its subsequent tool calls are blocked.");
        router.refresh();
      } catch { setMessage("Connection could not be updated. Refresh and try again."); }
    });
  }
  return (
    <div className="space-y-6" aria-busy={pending}>
      {!owner && <p className="rounded-lg border border-line p-4 text-sm text-ink-muted">Only the website owner configured in ADMIN_EMAILS can change these controls.</p>}
      <Card className="border border-line bg-surface/40 text-ink ring-0">
        <CardHeader><CardTitle><h2>Agent access</h2></CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div><Label htmlFor="mcp-enabled" className="text-base">Enable website MCP</Label><p className="mt-1 text-sm text-ink-muted">The master switch blocks all agent tools, including existing connections. Website visitors and the admin panel stay available.</p></div>
            <Switch id="mcp-enabled" checked={policy.enabled} disabled={pending || !owner} onCheckedChange={enabled => save({ ...policy, enabled })} />
          </div>
          <Button variant="destructive" className="min-h-11" disabled={pending || !owner || !policy.enabled} onClick={() => save({ ...policy, enabled: false })}>Disable all agent access</Button>
          <p className="text-xs text-ink-muted">Changes block subsequent operations. Work already committed cannot be undone. Newsletter sends check permissions before every batch.</p>
        </CardContent>
      </Card>
      <p role="status" aria-live="polite" className="min-h-6 text-sm text-ink">{pending ? "Saving controls…" : message}</p>
      <Card className="border border-line bg-surface/40 text-ink ring-0">
        <CardHeader><CardTitle><h2>Capabilities</h2></CardTitle></CardHeader>
        <CardContent className="divide-y divide-line">
          {(Object.entries(CAPABILITIES) as [Capability, string][]).map(([key, label]) => <div key={key} className="flex min-h-14 items-center justify-between gap-4 py-3">
            <Label htmlFor={`mcp-${key}`}>{label}</Label>
            <Switch id={`mcp-${key}`} checked={policy.capabilities[key]} disabled={pending || !owner} onCheckedChange={enabled => save({ ...policy, capabilities: { ...policy.capabilities, [key]: enabled } })} />
          </div>)}
        </CardContent>
      </Card>
      <Card className="border border-line bg-surface/40 text-ink ring-0">
        <CardHeader><CardTitle><h2>Connected agents</h2></CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-ink-muted">Each connection represents an admin account and OAuth client. New clients inherit the capabilities above. Disabling one client does not block other clients.</p>
          {!connectionState.length && <p className="text-sm text-ink-muted">No agents have called a tool yet.</p>}
          {connectionState.map(connection => <div key={connection.id} className="flex items-center justify-between gap-4 rounded-lg border border-line p-4">
            <div className="min-w-0"><Label htmlFor={`connection-${connection.id}`} className="break-all">{connection.email}</Label><p className="mt-1 break-all font-mono text-xs text-ink-muted">{connection.clientId}</p><p className="mt-1 text-xs text-ink-muted">Last used: {connection.lastSeenAt.replace("T", " ").replace(".000Z", " UTC")}</p></div>
            <Switch id={`connection-${connection.id}`} checked={connection.enabled} disabled={pending || !owner} onCheckedChange={enabled => toggleConnection(connection.id, enabled)} aria-label={`Allow ${connection.clientId} for ${connection.email}`} />
          </div>)}
        </CardContent>
      </Card>
    </div>
  );
}
