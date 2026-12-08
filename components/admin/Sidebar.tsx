"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenText, Briefcase, FileText, Inbox, LayoutDashboard, Mail, MapPin, MessageSquareQuote, Settings, ShieldCheck, Sparkles, UserRoundSearch, Users } from "lucide-react";
import { Sidebar, SidebarHeader, SidebarContent, SidebarGroup, SidebarGroupLabel, SidebarGroupContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, useSidebar } from "@/components/ui/sidebar";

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


export function AdminSidebar() {
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();
  return <Sidebar className="admin-standard-sidebar" collapsible="offcanvas">
    <SidebarHeader>
      <Link href="/admin" className="workspace-brand px-2 py-2">
        <span className="workspace-mark" aria-hidden="true">V</span>
        <span><strong>VeilCode</strong><small>Workspace</small></span>
      </Link>
    </SidebarHeader>
    <SidebarContent>
      <nav aria-label="Admin navigation">
        {groups.map(({ label, links }) => <SidebarGroup key={label}>
          <SidebarGroupLabel>{label}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu aria-label={label}>
              {links.map(({ href, label, icon: Icon }) => {
                const active = pathname === href || (href !== "/admin" && pathname.startsWith(href + "/"));
                return <SidebarMenuItem key={href}>
                  <SidebarMenuButton asChild isActive={active}>
                    <Link href={href} prefetch={false} aria-current={active ? (pathname === href ? "page" : "location") : undefined}
                      onClick={() => { if (isMobile) setOpenMobile(false); }}>
                      <Icon aria-hidden="true" /><span>{label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>;
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>)}
      </nav>
    </SidebarContent>
  </Sidebar>;
}
