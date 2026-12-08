"use client";

import { UserButton } from "@clerk/nextjs";
import { useClerkAppearance } from "./useClerkAppearance";
import { SignOutConfirmation } from "./SignOutConfirmation";
import { LogOut } from "lucide-react";

export function ThemedUserButton() {
  const appearance = useClerkAppearance();
  return <SignOutConfirmation>{(request) => (
    <UserButton appearance={{ ...appearance, elements: { ...appearance.elements, userButtonPopoverActionButton__signOut: { display: "none" } } }}>
      <UserButton.MenuItems>
        <UserButton.Action label="Sign out of workspace" labelIcon={<LogOut size={16} />} onClick={request} />
      </UserButton.MenuItems>
    </UserButton>
  )}</SignOutConfirmation>;
}
