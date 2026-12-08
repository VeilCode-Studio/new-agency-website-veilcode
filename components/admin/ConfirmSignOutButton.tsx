"use client";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SignOutConfirmation } from "@/components/auth/SignOutConfirmation";

export function ConfirmSignOutButton() {
  return <SignOutConfirmation>{(request) => (
    <Button type="button" variant="ghost" size="icon" className="workspace-icon-button" aria-label="Sign out" title="Sign out" onClick={request}>
      <LogOut aria-hidden="true" />
    </Button>
  )}</SignOutConfirmation>;
}
