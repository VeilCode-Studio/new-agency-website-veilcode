import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { AdminContext } from "@/lib/auth/admin";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ThemedUserButton } from "@/components/auth/ThemedUserButton";
import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ConfirmSignOutButton } from "./ConfirmSignOutButton";

export function AdminHeader({ admin }: { admin: AdminContext }) {
  return (
    <header className="workspace-header workspace-glass">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <SidebarTrigger className="workspace-icon-button" />
        <Link href="/admin" className="workspace-brand">
          <span className="workspace-mark" aria-hidden="true">V</span>
          <span><strong>VeilCode</strong><small>Workspace</small></span>
        </Link>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
        <Button asChild variant="ghost" className="workspace-icon-button" aria-label="View public site">
          <Link href="/" title="View public site"><span className="hidden sm:inline">View site</span><ArrowUpRight aria-hidden="true" /></Link>
        </Button>
        <ThemeToggle size="sm" className="workspace-theme" />
        <span className="sr-only">Signed in as {admin.name ?? admin.email}</span>
        <ThemedUserButton />
        <ConfirmSignOutButton />
      </div>
    </header>
  );
}
