import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ClerkProvider } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";
import "@/app/workspace.css";

export const metadata: Metadata = {
  title: "Admin Access",
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider>
      <main className="workspace-scope workspace-scene workspace-auth">
        <div className="workspace-auth-card workspace-glass">
          <div className="workspace-auth-brand">
            <Link href="/" className="workspace-brand">
              <span className="workspace-mark" aria-hidden="true">V</span>
              <span><strong>VeilCode</strong><small>Workspace</small></span>
            </Link>
            <Button asChild variant="ghost" className="workspace-icon-button">
              <Link href="/">View site <ArrowUpRight aria-hidden="true" /></Link>
            </Button>
          </div>
          {children}
        </div>
      </main>
    </ClerkProvider>
  );
}
