import { Loader2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../lib/api";
import { PRIORITY_LABEL, STATUS_LABEL, ticketNumber } from "../lib/format";
import { PRIORITIES, STATUSES, type Ticket, type TicketInput } from "../lib/types";
import { Modal } from "./Modal";
import { useToast } from "./Toast";

interface Props {
  open: boolean;
  ticket?: Ticket | null; // present = edit mode
  onClose: () => void;
  onSaved: (ticket: Ticket) => void;
}

const EMPTY: TicketInput = {
  title: "",
  description: "",
  customer_name: "",
  customer_email: "",
  priority: "medium",
  status: "open",
  category: "",
  assignee: "",
};

const CATEGORY_SUGGESTIONS = ["Billing", "Technical", "Account", "Shipping", "Refund", "Feature request", "General"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(v: TicketInput): Record<string, string> {
  const e: Record<string, string> = {};
  if (!v.title.trim()) e.title = "Title is required";
  else if (v.title.length > 200) e.title = "Title must be 200 characters or fewer";
  if (!v.customer_name.trim()) e.customer_name = "Customer name is required";
  if (!v.customer_email.trim()) e.customer_email = "Customer email is required";
  else if (!EMAIL_RE.test(v.customer_email.trim())) e.customer_email = "Enter a valid email address";
  if (v.description.length > 10000) e.description = "Description is too long";
  return e;
}

export function TicketFormModal({ open, ticket, onClose, onSaved }: Props) {
  const toast = useToast();
  const isEdit = Boolean(ticket);
  const [values, setValues] = useState<TicketInput>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError(null);
    setValues(
      ticket
        ? {
            title: ticket.title,
            description: ticket.description,
            customer_name: ticket.customer_name,
            customer_email: ticket.customer_email,
            priority: ticket.priority,
            status: ticket.status,
            category: ticket.category ?? "",
            assignee: ticket.assignee ?? "",
          }
        : EMPTY,
    );
  }, [open, ticket]);

  const set = <K extends keyof TicketInput>(key: K, value: TicketInput[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: "" }));
  };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;

    setSaving(true);
    setFormError(null);
    const payload: TicketInput = {
      ...values,
      category: values.category?.trim() || null,
      assignee: values.assignee?.trim() || null,
    };
    try {
      const saved = ticket ? await api.updateTicket(ticket.id, payload) : await api.createTicket(payload);
      toast(isEdit ? `Ticket ${ticketNumber(saved.id)} updated` : `Ticket ${ticketNumber(saved.id)} created`);
      onSaved(saved);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.details.length) {
        setErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
      }
      setFormError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  }

  const fieldError = (key: string) =>
    errors[key] ? <p className="mt-1 text-xs text-red-600">{errors[key]}</p> : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit ticket ${ticketNumber(ticket!.id)}` : "New support ticket"}
      description={isEdit ? "Changes are saved to the shared ResolveIQ database." : "Log a new customer issue."}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="ticket-form" className="btn-primary" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? "Save changes" : "Create ticket"}
          </button>
        </>
      }
    >
      <form id="ticket-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div>
        )}
        <div>
          <label className="label" htmlFor="title">
            Subject <span className="text-red-500">*</span>
          </label>
          <input
            id="title"
            className="input"
            value={values.title}
            maxLength={200}
            placeholder="e.g. Unable to download invoice"
            onChange={(e) => set("title", e.target.value)}
            autoFocus
          />
          {fieldError("title")}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="customer_name">
              Customer name <span className="text-red-500">*</span>
            </label>
            <input
              id="customer_name"
              className="input"
              value={values.customer_name}
              maxLength={120}
              onChange={(e) => set("customer_name", e.target.value)}
            />
            {fieldError("customer_name")}
          </div>
          <div>
            <label className="label" htmlFor="customer_email">
              Customer email <span className="text-red-500">*</span>
            </label>
            <input
              id="customer_email"
              type="email"
              className="input"
              value={values.customer_email}
              maxLength={254}
              placeholder="name@company.com"
              onChange={(e) => set("customer_email", e.target.value)}
            />
            {fieldError("customer_email")}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="priority">
              Priority
            </label>
            <select
              id="priority"
              className="input"
              value={values.priority}
              onChange={(e) => set("priority", e.target.value as TicketInput["priority"])}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="status">
              Status
            </label>
            <select
              id="status"
              className="input"
              value={values.status}
              onChange={(e) => set("status", e.target.value as TicketInput["status"])}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="category">
              Category
            </label>
            <input
              id="category"
              className="input"
              list="category-suggestions"
              value={values.category ?? ""}
              maxLength={60}
              placeholder="e.g. Billing"
              onChange={(e) => set("category", e.target.value)}
            />
            <datalist id="category-suggestions">
              {CATEGORY_SUGGESTIONS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            {fieldError("category")}
          </div>
          <div>
            <label className="label" htmlFor="assignee">
              Assignee
            </label>
            <input
              id="assignee"
              className="input"
              value={values.assignee ?? ""}
              maxLength={120}
              placeholder="Support agent"
              onChange={(e) => set("assignee", e.target.value)}
            />
            {fieldError("assignee")}
          </div>
        </div>

        <div>
          <label className="label" htmlFor="description">
            Description
          </label>
          <textarea
            id="description"
            className="input min-h-32 resize-y"
            value={values.description}
            maxLength={10000}
            placeholder="What is the customer experiencing? Include steps, order numbers, error messages…"
            onChange={(e) => set("description", e.target.value)}
          />
          {fieldError("description")}
        </div>
      </form>
    </Modal>
  );
}
