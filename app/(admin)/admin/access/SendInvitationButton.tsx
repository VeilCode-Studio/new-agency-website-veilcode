"use client";

import { useActionState } from "react";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sendInvitationAction, type AddAdminState } from "./actions";

export function SendInvitationButton({ email, requestKey }: { email: string; requestKey: string }) {
  const [state, action, pending] = useActionState(
    sendInvitationAction.bind(null, email, requestKey), { ok: false } as AddAdminState,
  );
  return <form action={action} className="grid justify-items-end gap-1">
    <Button type="submit" variant="outline" size="sm" disabled={pending || state.ok}>
      <Mail aria-hidden="true" />{pending ? "Sending…" : state.ok ? "Invitation sent" : "Send invitation"}
    </Button>
    <span role={state.error ? "alert" : "status"} className="max-w-64 text-xs text-ink-muted">{state.error ?? state.message}</span>
  </form>;
}
