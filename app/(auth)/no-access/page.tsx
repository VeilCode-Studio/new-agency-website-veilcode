"use client";

import Link from "next/link";
import { ArrowLeft, LogOut, ShieldAlert } from "lucide-react";
import { useUser } from "@clerk/nextjs";
import { SignOutConfirmation } from "@/components/auth/SignOutConfirmation";
import { Button } from "@/components/ui/button";

export default function NoAccessPage() {
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;
  return (
    <section className="grid gap-3" aria-labelledby="access-heading">
      <span className="workspace-mark"><ShieldAlert size={18} aria-hidden="true" /></span>
      <h1 id="access-heading" className="text-2xl leading-tight font-semibold tracking-tight">Admin access required</h1>
      <p className="text-sm text-ink-muted">Ask an existing admin to add your email in Team Access, then sign in again.</p>
      {email && <p className="rounded-xl border border-line bg-surface p-3 text-sm [overflow-wrap:anywhere]">Signed in as <strong>{email}</strong></p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {user ? (
          <SignOutConfirmation redirectUrl="/sign-in">{(request) => (
            <Button type="button" onClick={request}><LogOut aria-hidden="true" /> Try another email</Button>
          )}</SignOutConfirmation>
        ) : (
          <Button asChild><Link href="/sign-in"><ArrowLeft aria-hidden="true" /> Back to sign-in</Link></Button>
        )}
      </div>
    </section>
  );
}
