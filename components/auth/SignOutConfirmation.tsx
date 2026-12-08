"use client";
import { useRef, useState } from "react";
import { useClerk } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel,
} from "@/components/ui/alert-dialog";

export function SignOutConfirmation({ children, redirectUrl = "/" }: {
  children: (requestSignOut: () => void) => React.ReactNode;
  redirectUrl?: string;
}) {
  const { signOut } = useClerk();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const triggerArea = useRef<HTMLSpanElement>(null);
  const [invoker, setInvoker] = useState<HTMLElement | null>(null);
  async function confirm() {
    setPending(true);
    setError("");
    try { await signOut({ redirectUrl }); }
    catch { setError("Could not sign out. Please try again."); setPending(false); }
  }
  return <AlertDialog open={open} onOpenChange={(next) => { if (!pending) setOpen(next); }}>
    <span ref={triggerArea} className="contents">{children(() => {
      setInvoker(document.activeElement instanceof HTMLElement ? document.activeElement : null);
      setError("");
      setOpen(true);
    })}</span>
    <AlertDialogContent className="workspace-scope" onCloseAutoFocus={(event) => {
      event.preventDefault();
      const target = invoker?.isConnected ? invoker : triggerArea.current?.querySelector("button");
      target?.focus();
    }}>
      <AlertDialogHeader>
        <AlertDialogTitle>Sign out of VeilCode?</AlertDialogTitle>
        <AlertDialogDescription>Save any changes you want to keep before signing out.</AlertDialogDescription>
      </AlertDialogHeader>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={pending}>Stay signed in</AlertDialogCancel>
        <Button type="button" disabled={pending} onClick={confirm}>{pending ? "Signing out…" : "Sign out"}</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
