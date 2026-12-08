import Link from "next/link";
import { ArrowUpRight, Briefcase, FileText, Inbox, Mail, MapPin, Plus, Sparkles, UserRoundSearch, Users } from "lucide-react";
import { sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { db } from "@/db/drizzle";
import {
  admins,
  blogPosts,
  clientInquiries,
  jobOpenings,
  newsletterSubscriptionTable,
  projects,
  services,
} from "@/db/schema";
import { PageHeader } from "@/components/admin/PageHeader";
import { requireAdmin } from "@/lib/auth/admin";
import { RecentActivity } from "@/components/admin/dashboard/RecentActivity";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

async function safeCount(table: PgTable, label: string): Promise<number | null> {
  try {
    const [row] = await db.select({ c: sql<number>`count(*)::int` }).from(table);
    return row?.c ?? 0;
  } catch (err) {
    console.warn(`[admin/dashboard] count failed for ${label}:`, err);
    return null;
  }
}

async function getCounts() {
  const [p, s, b, c, i, n, a] = await Promise.all([
    safeCount(projects, "projects"),
    safeCount(services, "services"),
    safeCount(blogPosts, "blog_posts"),
    safeCount(jobOpenings, "job_openings"),
    safeCount(clientInquiries, "client_inquiries"),
    safeCount(newsletterSubscriptionTable, "newsletter_subscription"),
    safeCount(admins, "admins"),
  ]);

  return {
    projects: p,
    services: s,
    blog: b,
    careers: c,
    inquiries: i,
    newsletter: n,
    admins: a,
  };
}

function countDisplay(value: number | null): string {
  return value === null ? "—" : String(value);
}

function hasMissingTables(counts: Record<string, number | null>): boolean {
  return Object.values(counts).some((v) => v === null);
}

const STAT_CARDS = [
  { key: "projects", label: "Projects", href: "/admin/projects", icon: Briefcase },
  { key: "services", label: "Services", href: "/admin/services", icon: Sparkles },
  { key: "blog", label: "Blog posts", href: "/admin/blog", icon: FileText },
  { key: "careers", label: "Open positions", href: "/admin/careers", icon: UserRoundSearch },
  { key: "newsletter", label: "Subscribers", href: "/admin/newsletter", icon: Mail },
  { key: "admins", label: "Team members", href: "/admin/access", icon: Users },
] as const;

export default async function AdminDashboardPage() {
  const admin = await requireAdmin();
  const counts = await getCounts();
  const schemaIncomplete = hasMissingTables(counts);

  return (
    <>
      <PageHeader
        title="Command Center"
        description={`Welcome back, ${admin.name ?? admin.email.split("@")[0]}. Manage your website and incoming work here.`}
        action={<Button asChild className="rounded-full"><Link href="/admin/blog/new"><Plus aria-hidden="true" /> New post</Link></Button>}
      />

      {schemaIncomplete && (
        <div className="mb-6 rounded-xl border border-svc-social-border bg-svc-social-dim p-4 text-sm text-svc-social">
          <div className="font-semibold">One or more tables are missing from the database.</div>
          <p className="mt-1 text-xs text-ink-muted">
            Run <code className="rounded bg-surface px-1.5 py-0.5 text-ink">npx drizzle-kit push</code>{" "}
            from the project root to apply the Phase 1 schema to Neon. Cards below will show “—”
            until each table exists.
          </p>
        </div>
      )}

      <section className="workspace-overview" aria-label="Workspace overview">
        <Card className="workspace-feature rounded-3xl border py-0 ring-0">
          <CardContent className="flex h-full min-h-44 flex-col justify-between gap-4 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Client inquiries</h2>
              <Inbox size={20} aria-hidden="true" />
            </div>
            <p className="font-display text-5xl leading-none font-semibold tracking-tighter tabular-nums">{countDisplay(counts.inquiries)}</p>
            <Button asChild variant="outline" className="w-fit rounded-full">
              <Link href="/admin/inquiries">View inquiries <ArrowUpRight aria-hidden="true" /></Link>
            </Button>
          </CardContent>
        </Card>
        <div className="workspace-metrics">
        {STAT_CARDS.map((card) => (
          <Link
            key={card.key}
            href={card.href}
            className="group min-w-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Card className="workspace-tile h-full rounded-2xl border py-0 ring-0">
              <CardContent className="space-y-2 p-3.5 sm:p-4">
                <div className="flex items-start justify-between gap-2 text-sm font-semibold">
                  <span>{card.label}</span><card.icon size={17} className="shrink-0 text-ink-muted" aria-hidden="true" />
                </div>
                <p className="font-display text-3xl leading-none font-semibold tracking-tight tabular-nums">{countDisplay(counts[card.key])}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
        </div>
      </section>

      <section className="mt-6" aria-labelledby="activity-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="activity-title" className="font-display text-xl font-semibold tracking-tight">Recent activity</h2>
          <Button asChild variant="outline" className="rounded-full"><Link href="/admin/locations"><MapPin aria-hidden="true" /> Manage locations</Link></Button>
        </div>
        <RecentActivity />
      </section>
    </>
  );
}
