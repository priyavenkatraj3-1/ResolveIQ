import { ArrowLeft, Bot, Mail, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PriorityBadge, SourceBadge, StatusBadge } from "../components/Badges";
import { ConfirmDeleteModal } from "../components/ConfirmDeleteModal";
import { ErrorState, LoadingState } from "../components/States";
import { TicketFormModal } from "../components/TicketFormModal";
import { useToast } from "../components/Toast";
import { api } from "../lib/api";
import { formatDate, PRIORITY_LABEL, STATUS_LABEL, ticketNumber } from "../lib/format";
import { PRIORITIES, STATUSES, type Priority, type Status } from "../lib/types";
import { useAsync } from "../lib/useAsync";

export function TicketDetailPage() {
  const { id } = useParams();
  const ticketId = Number(id);
  const navigate = useNavigate();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);

  const { data: ticket, error, loading, reload, setData } = useAsync(() => api.getTicket(ticketId), [ticketId], 15_000);

  if (!Number.isInteger(ticketId) || ticketId <= 0) return <ErrorState message="Invalid ticket id." />;
  if (loading && !ticket) return <LoadingState label="Loading ticket…" />;
  if (error && !ticket)
    return (
      <div>
        <ErrorState message={error} onRetry={reload} />
        <div className="text-center">
          <Link to="/tickets" className="text-sm font-medium text-brand-600">
            Back to tickets
          </Link>
        </div>
      </div>
    );
  const t = ticket!;

  async function quickUpdate(change: { status?: Status; priority?: Priority }) {
    setSaving(true);
    try {
      const updated = await api.updateTicket(t.id, change);
      setData(updated);
      toast(`Ticket ${ticketNumber(t.id)} updated`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Link to="/tickets" className="mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> All tickets
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-slate-400">{ticketNumber(t.id)}</span>
            <StatusBadge status={t.status} />
            <PriorityBadge priority={t.priority} />
            <SourceBadge source={t.source} />
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight break-words text-slate-900">{t.title}</h1>
        </div>
        <div className="flex shrink-0 gap-2">
          <button className="btn-secondary" onClick={() => setEditing(true)}>
            <Pencil className="h-4 w-4" /> Edit
          </button>
          <button className="btn-secondary text-red-600 hover:bg-red-50" onClick={() => setDeleting(true)}>
            <Trash2 className="h-4 w-4" /> Delete
          </button>
        </div>
      </div>

      {t.source === "mcp" && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800">
          <Bot className="mt-0.5 h-4 w-4 shrink-0" />
          This ticket was created by Claude through the ResolveIQ MCP server. You can edit it like any other ticket.
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-900">Description</h2>
          {t.description ? (
            <p className="mt-3 text-sm leading-relaxed break-words whitespace-pre-wrap text-slate-700">{t.description}</p>
          ) : (
            <p className="mt-3 text-sm text-slate-400 italic">No description provided.</p>
          )}
        </section>

        <aside className="space-y-6">
          <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Quick actions</h2>
            <div className="mt-4 space-y-3">
              <div>
                <label className="label" htmlFor="quick-status">
                  Status
                </label>
                <select
                  id="quick-status"
                  className="input"
                  value={t.status}
                  disabled={saving}
                  onChange={(e) => quickUpdate({ status: e.target.value as Status })}
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="quick-priority">
                  Priority
                </label>
                <select
                  id="quick-priority"
                  className="input"
                  value={t.priority}
                  disabled={saving}
                  onChange={(e) => quickUpdate({ priority: e.target.value as Priority })}
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_LABEL[p]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Details</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-slate-500">Customer</dt>
                <dd className="font-medium text-slate-900">{t.customer_name}</dd>
                <dd>
                  <a href={`mailto:${t.customer_email}`} className="inline-flex items-center gap-1 text-brand-600 hover:underline">
                    <Mail className="h-3.5 w-3.5" /> {t.customer_email}
                  </a>
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Category</dt>
                <dd className="text-right text-slate-900">{t.category ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Assignee</dt>
                <dd className="text-right text-slate-900">{t.assignee ?? "Unassigned"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Created</dt>
                <dd className="text-right text-slate-900">{formatDate(t.created_at)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Last updated</dt>
                <dd className="text-right text-slate-900">{formatDate(t.updated_at)}</dd>
              </div>
              {t.resolved_at && (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Resolved</dt>
                  <dd className="text-right text-slate-900">{formatDate(t.resolved_at)}</dd>
                </div>
              )}
            </dl>
          </section>
        </aside>
      </div>

      <TicketFormModal open={editing} ticket={t} onClose={() => setEditing(false)} onSaved={(u) => setData(u)} />
      <ConfirmDeleteModal
        ticket={deleting ? t : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate("/tickets", { replace: true })}
      />
    </>
  );
}
