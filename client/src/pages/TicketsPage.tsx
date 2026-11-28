import { Bot, ChevronLeft, ChevronRight, Pencil, Search, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { PriorityBadge, StatusBadge } from "../components/Badges";
import { ConfirmDeleteModal } from "../components/ConfirmDeleteModal";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "../components/States";
import { TicketFormModal } from "../components/TicketFormModal";
import { api } from "../lib/api";
import { PRIORITY_LABEL, SORT_LABEL, SOURCE_LABEL, STATUS_LABEL, ticketNumber, timeAgo } from "../lib/format";
import {
  PRIORITIES,
  SORTS,
  SOURCES,
  STATUSES,
  type Priority,
  type Sort,
  type Source,
  type Status,
  type Ticket,
} from "../lib/types";
import { useAsync } from "../lib/useAsync";

const PAGE_SIZE = 20;

function pick<T extends string>(value: string | null, allowed: readonly T[]): T | undefined {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

export function TicketsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const status = pick<Status>(params.get("status"), STATUSES);
  const priority = pick<Priority>(params.get("priority"), PRIORITIES);
  const source = pick<Source>(params.get("source"), SOURCES);
  const sort = pick<Sort>(params.get("sort"), SORTS) ?? "newest";
  const search = params.get("q") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);

  const [searchInput, setSearchInput] = useState(search);
  const [editing, setEditing] = useState<Ticket | null>(null);
  const [deleting, setDeleting] = useState<Ticket | null>(null);

  const updateParam = (key: string, value: string | undefined) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== "page") next.delete("page");
        return next;
      },
      { replace: true },
    );
  };

  // Debounce search typing so we don't query on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput.trim() !== search) updateParam("q", searchInput.trim() || undefined);
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  useEffect(() => setSearchInput(search), [search]);

  const list = useAsync(
    () =>
      api.listTickets({
        search: search || undefined,
        status,
        priority,
        source,
        sort,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      }),
    [search, status, priority, source, sort, page],
    15_000,
  );

  const hasFilters = Boolean(search || status || priority || source);
  const total = list.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const clearFilters = () => {
    setSearchInput("");
    setParams(sort !== "newest" ? { sort } : {}, { replace: true });
  };

  return (
    <>
      <PageHeader title="Tickets" subtitle="Search, filter and manage every customer support ticket." />

      <div className="card">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input pl-9"
              type="search"
              placeholder="Search by subject, customer, email, category or RIQ-number…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              aria-label="Search tickets"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex">
            <select
              className="input lg:w-36"
              value={status ?? ""}
              onChange={(e) => updateParam("status", e.target.value || undefined)}
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            <select
              className="input lg:w-36"
              value={priority ?? ""}
              onChange={(e) => updateParam("priority", e.target.value || undefined)}
              aria-label="Filter by priority"
            >
              <option value="">All priorities</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
            <select
              className="input lg:w-40"
              value={source ?? ""}
              onChange={(e) => updateParam("source", e.target.value || undefined)}
              aria-label="Filter by source"
            >
              <option value="">All sources</option>
              {SOURCES.map((s) => (
                <option key={s} value={s}>
                  {SOURCE_LABEL[s]}
                </option>
              ))}
            </select>
            <select
              className="input lg:w-44"
              value={sort}
              onChange={(e) => updateParam("sort", e.target.value === "newest" ? undefined : e.target.value)}
              aria-label="Sort tickets"
            >
              {SORTS.map((s) => (
                <option key={s} value={s}>
                  {SORT_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
          {hasFilters && (
            <button className="btn-ghost" onClick={clearFilters}>
              <X className="h-4 w-4" /> Clear
            </button>
          )}
        </div>

        {/* Body */}
        {list.loading && !list.data ? (
          <LoadingState label="Loading tickets…" />
        ) : list.error && !list.data ? (
          <ErrorState message={list.error} onRetry={list.reload} />
        ) : total === 0 ? (
          <EmptyState
            title={hasFilters ? "No matching tickets" : "No tickets yet"}
            body={
              hasFilters
                ? "Try a different search term or clear the filters."
                : "Create a ticket with the New ticket button, or ask Claude to create one through MCP."
            }
            action={
              hasFilters ? (
                <button className="btn-secondary" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50/70">
                  <tr className="text-left text-xs font-medium tracking-wide text-slate-500 uppercase">
                    <th className="px-4 py-3">Ticket</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Assignee</th>
                    <th className="px-4 py-3">Updated</th>
                    <th className="px-4 py-3 text-right">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.data!.items.map((t) => (
                    <tr
                      key={t.id}
                      className="cursor-pointer hover:bg-slate-50"
                      onClick={() => navigate(`/tickets/${t.id}`)}
                    >
                      <td className="max-w-sm px-4 py-3">
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          {ticketNumber(t.id)}
                          {t.category && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-500">{t.category}</span>}
                          {t.source === "mcp" && (
                            <span className="flex items-center gap-1 text-violet-600" title="Created by Claude via MCP">
                              <Bot className="h-3.5 w-3.5" /> Claude
                            </span>
                          )}
                        </div>
                        <Link
                          to={`/tickets/${t.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="block truncate font-medium text-slate-900 hover:text-brand-600"
                        >
                          {t.title}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-700">{t.customer_name}</p>
                        <p className="text-xs text-slate-500">{t.customer_email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <PriorityBadge priority={t.priority} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="px-4 py-3 text-slate-600">{t.assignee ?? <span className="text-slate-400">Unassigned</span>}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">{timeAgo(t.updated_at)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                          <button className="btn-ghost p-2" onClick={() => setEditing(t)} aria-label={`Edit ${ticketNumber(t.id)}`}>
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            className="btn-ghost p-2 hover:bg-red-50 hover:text-red-600"
                            onClick={() => setDeleting(t)}
                            aria-label={`Delete ${ticketNumber(t.id)}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {list.data!.items.map((t) => (
                <li key={t.id}>
                  <Link to={`/tickets/${t.id}`} className="block px-4 py-3.5 active:bg-slate-50">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      {ticketNumber(t.id)} · {timeAgo(t.updated_at)}
                      {t.source === "mcp" && <Bot className="h-3.5 w-3.5 text-violet-500" />}
                    </div>
                    <p className="mt-0.5 font-medium text-slate-900">{t.title}</p>
                    <p className="text-xs text-slate-500">{t.customer_name}</p>
                    <div className="mt-2 flex gap-2">
                      <PriorityBadge priority={t.priority} />
                      <StatusBadge status={t.status} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>

            {/* Pagination */}
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
              <p>
                Showing <span className="font-medium text-slate-700">{(page - 1) * PAGE_SIZE + 1}</span>–
                <span className="font-medium text-slate-700">{Math.min(page * PAGE_SIZE, total)}</span> of{" "}
                <span className="font-medium text-slate-700">{total}</span>
              </p>
              <div className="flex gap-2">
                <button
                  className="btn-secondary px-2.5"
                  disabled={page <= 1}
                  onClick={() => updateParam("page", String(page - 1))}
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  className="btn-secondary px-2.5"
                  disabled={page >= pageCount}
                  onClick={() => updateParam("page", String(page + 1))}
                  aria-label="Next page"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <TicketFormModal open={Boolean(editing)} ticket={editing} onClose={() => setEditing(null)} onSaved={() => list.reload()} />
      <ConfirmDeleteModal ticket={deleting} onClose={() => setDeleting(null)} onDeleted={() => list.reload()} />
    </>
  );
}
