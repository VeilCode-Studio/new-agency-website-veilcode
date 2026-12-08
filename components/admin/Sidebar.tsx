"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpenText, Briefcase, FileText, Inbox, LayoutDashboard, Mail, MapPin, Menu,
  MessageSquareQuote, Settings, ShieldCheck, Sparkles, UserRoundSearch, Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const groups = [
  { label: "Workspace", links: [
    { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  ] },
  { label: "Website", links: [
    { href: "/admin/projects", label: "Projects", icon: Briefcase },
    { href: "/admin/services", label: "Services", icon: Sparkles },
    { href: "/admin/locations", label: "Locations", icon: MapPin },
    { href: "/admin/seo-pages", label: "SEO pages", icon: BookOpenText },
    { href: "/admin/blog", label: "Blog", icon: FileText },
    { href: "/admin/testimonials", label: "Testimonials", icon: MessageSquareQuote },
  ] },
  { label: "Audience", links: [
    { href: "/admin/inquiries", label: "Inquiries", icon: Inbox },
    { href: "/admin/newsletter", label: "Newsletter", icon: Mail },
    { href: "/admin/careers", label: "Careers", icon: UserRoundSearch },
  ] },
  { label: "Administration", links: [
    { href: "/admin/settings", label: "Settings", icon: Settings },
    { href: "/admin/mcp", label: "Agent access", icon: ShieldCheck },
    { href: "/admin/access", label: "Team access", icon: Users },
  ] },
] as const;

function AdminNav({ inSheet = false }: { inSheet?: boolean }) {
  const pathname = usePathname();
  return (
    <nav className="workspace-nav" aria-label="Admin navigation">
      {groups.map(({ label, links }) => (
        <div key={label} className="workspace-nav-group">
          <p className="workspace-nav-label">{label}</p>
          <ul aria-label={label}>
            {links.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || (href !== "/admin" && pathname?.startsWith(`${href}/`));
              const link = (
                <Link href={href} aria-current={active ? (pathname === href ? "page" : "location") : undefined} prefetch={false}>
                  <Icon aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
              return <li key={href}>{inSheet ? <SheetClose asChild>{link}</SheetClose> : link}</li>;
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function AdminSidebar() {
  return (
    <aside className="workspace-sidebar workspace-glass">
      <Link href="/admin" className="workspace-brand workspace-sidebar-brand">
        <span className="workspace-mark" aria-hidden="true">V</span>
        <span><strong>VeilCode</strong><small>Workspace</small></span>
      </Link>
      <AdminNav />
    </aside>
  );
}

export function AdminMobileNav() {
  return (
    <div className="workspace-mobile-nav">
      <Sheet>
        <SheetTrigger asChild>
          <Button type="button" variant="outline" size="icon" className="workspace-icon-button" aria-label="Open admin navigation">
            <Menu aria-hidden="true" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="workspace-scope workspace-nav-sheet motion-reduce:animate-none motion-reduce:transition-none">
          <SheetHeader>
            <SheetTitle>VeilCode workspace</SheetTitle>
            <SheetDescription className="sr-only">Choose an admin page.</SheetDescription>
          </SheetHeader>
          <AdminNav inSheet />
        </SheetContent>
      </Sheet>
    </div>
  );
}
