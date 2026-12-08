import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { AdminSidebar } from "@/components/admin/Sidebar";
import { AdminHeader } from "@/components/admin/Header";
import { ClerkProvider } from "@clerk/nextjs";
import { SidebarProvider } from "@/components/ui/sidebar";
import "@/app/workspace.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <ClerkProvider>
      <SidebarProvider defaultOpen className="workspace-scope workspace-scene workspace-standard-admin">
        <a className="workspace-skip" href="#admin-content">Skip to content</a>
        <AdminSidebar />
        <div className="min-w-0 flex-1">
          <AdminHeader admin={admin} />
          <div className="workspace-grid">
          <main id="admin-content" tabIndex={-1} className="workspace-main workspace-glass">{children}</main>
          </div>
        </div>
      </SidebarProvider>
    </ClerkProvider>
  );
}
