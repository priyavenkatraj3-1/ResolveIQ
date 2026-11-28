import {
  AlertOctagon,
  ArrowRight,
  Bot,
  CheckCircle2,
  CircleDot,
  Inbox,
  Loader,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { PriorityBadge, SourceBadge, StatusBadge } from "../components/Badges";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "../components/States";
import { api } from "../lib/api";
import { PRIORITY_LABEL, ticketNumber, timeAgo } from "../lib/format";
import { PRIORITIES, type Priority } from "../lib/types";
import { useAsync } from "../lib/useAsync";

interface StatCardProps {
  label: string;
  value: number;
  icon: LucideIcon;
  tone: string;
  to: string;
  hint?: string;
}

function StatCard({ label, value, icon: Icon, tone, to, hint }: StatCardProps) {
  return (
    <Link to={to} className="card group p-5 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="h-4.5 w-4.5" />
        </div>
      </div>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
      <p className="mt-1 flex items-center gap-1 text-xs text-slate-400 group-hover:text-brand-600">
        {hint ?? "View tickets"} <ArrowRight className="h-3 w-3" />
      </p>
    </Link>
  );
}

const BAR_COLOR: Record<Priority, string> = {
  low: "bg-slate-400",
  medium: "bg-blue-500",
  high: "bg-orange-500",
  urgent: "bg-red-500",
};

export function DashboardPage() {
  const stats = useAsync(() => api.stats(), [], 10_000);
  const recent = useAsync(() => api.listTickets({ sort: "updated", limit: 6 }), [], 10_000);
  const urgent = useAsync(() => api.listTickets({ priority: "urgent", sort: "oldest", limit: 100 }), [], 10_000);

  const refresh = () => {
    void stats.reload();
    void recent.reload();
    void urgent.reload();
  };

  if (stats.loading && !stats.data) return <LoadingState label="Loading dashboard…" />;
  if (stats.error && !stats.data) return <ErrorState message={stats.error} onRetry={refresh} />;
  const s = stats.data!;
  const urgentActive = (urgent.data?.items ?? []).filter((t) => t.status !== "resolved").slice(0, 5);
  const resolutionRate = s.total ? Math.round((s.resolved / s.total) * 100) : 0;

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Live overview of your ResolveIQ support queue."
        actions={
          <button className="btn-secondary" onClick={refresh}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Total tickets" value={s.total} icon={Inbox} tone="bg-brand-50 text-brand-600" to="/tickets" />
        <StatCard label="Open" value={s.open} icon={CircleDot} tone="bg-sky-50 text-sky-600" to="/tickets?status=open" />
        <StatCard
          label="In progress"
          value={s.in_progress}
          icon={Loader}
          tone="bg-amber-50 text-amber-600"
          to="/tickets?status=in_progress"
        />
        <StatCard
          label="Resolved"
          value={s.resolved}
          icon={CheckCircle2}
          tone="bg-emerald-50 text-emerald-600"
          to="/tickets?status=resolved"
          hint={`${resolutionRate}% resolution rate`}
        />
        <StatCard
          label="Urgent"
          value={s.urgent}
          icon={AlertOctagon}
          tone="bg-red-50 text-red-600"
          to="/tickets?priority=urgent"
          hint="Unresolved urgent"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Recent activity</h2>
            <Link to="/tickets?sort=updated" className="text-sm font-medium text-brand-600 hover:text-brand-700">
              View all
            </Link>
          </div>
          {recent.data && recent.data.items.length === 0 ? (
            <EmptyState
              title="No tickets yet"
              body="Create your first ticket with the New ticket button, or ask Claude to create one over MCP."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {(recent.data?.items ?? []).map((t) => (
                <li key={t.id}>
                  <Link to={`/tickets/${t.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-slate-400">{ticketNumber(t.id)}</span>
                        {t.source === "mcp" && <Bot className="h-3.5 w-3.5 text-violet-500" aria-label="Created by Claude" />}
                      </div>
                      <p className="truncate text-sm font-medium text-slate-900">{t.title}</p>
                      <p className="truncate text-xs text-slate-500">
                        {t.customer_name} · updated {timeAgo(t.updated_at)}
                      </p>
                    </div>
                    <div className="hidden shrink-0 items-center gap-2 sm:flex">
                      <PriorityBadge priority={t.priority} />
                      <StatusBadge status={t.status} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Tickets by priority</h2>
            <div className="mt-4 space-y-3.5">
              {PRIORITIES.slice()
                .reverse()
                .map((p) => {
                  const count = s.by_priority[p];
                  const pct = s.total ? (count / s.total) * 100 : 0;
                  return (
                    <Link key={p} to={`/tickets?priority=${p}`} className="block">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-600">{PRIORITY_LABEL[p]}</span>
                        <span className="font-medium text-slate-900 tabular-nums">{count}</span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className={`h-full rounded-full ${BAR_COLOR[p]}`} style={{ width: `${pct}%` }} />
                      </div>
                    </Link>
                  );
                })}
            </div>
            <div className="mt-5 flex items-center justify-between rounded-lg bg-violet-50 px-3 py-2.5 text-sm">
              <span className="flex items-center gap-2 text-violet-700">
                <Bot className="h-4 w-4" /> Created by Claude
              </span>
              <span className="font-semibold text-violet-800 tabular-nums">{s.created_by_mcp}</span>
            </div>
          </section>

          <section className="card">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">Urgent queue</h2>
            </div>
            {urgentActive.length === 0 ? (
              <p className="px-5 py-6 text-center text-sm text-slate-500">No unresolved urgent tickets 🎉</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {urgentActive.map((t) => (
                  <li key={t.id}>
                    <Link to={`/tickets/${t.id}`} className="block px-5 py-3 hover:bg-slate-50">
                      <p className="truncate text-sm font-medium text-slate-900">{t.title}</p>
                      <div className="mt-1 flex items-center gap-2">
                        <StatusBadge status={t.status} />
                        <SourceBadge source={t.source} />
                        <span className="text-xs text-slate-400">{timeAgo(t.created_at)}</span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
