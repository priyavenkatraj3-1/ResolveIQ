import { AlertTriangle, Loader2 } from "lucide-react";
import { useState } from "react";
import { api } from "../lib/api";
import { ticketNumber } from "../lib/format";
import type { Ticket } from "../lib/types";
import { Modal } from "./Modal";
import { useToast } from "./Toast";

interface Props {
  ticket: Ticket | null;
  onClose: () => void;
  onDeleted: (id: number) => void;
}

export function ConfirmDeleteModal({ ticket, onClose, onDeleted }: Props) {
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    if (!ticket) return;
    setDeleting(true);
    try {
      await api.deleteTicket(ticket.id);
      toast(`Ticket ${ticketNumber(ticket.id)} deleted`);
      onDeleted(ticket.id);
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete ticket", "error");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Modal
      open={Boolean(ticket)}
      onClose={onClose}
      size="sm"
      title="Delete ticket?"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose} disabled={deleting}>
            Cancel
          </button>
          <button className="btn-danger" onClick={handleDelete} disabled={deleting}>
            {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
            Delete permanently
          </button>
        </>
      }
    >
      <div className="flex gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100">
          <AlertTriangle className="h-5 w-5 text-red-600" />
        </div>
        <p className="text-sm text-slate-600">
          <span className="font-medium text-slate-900">
            {ticket && `${ticketNumber(ticket.id)} · ${ticket.title}`}
          </span>{" "}
          will be permanently removed from ResolveIQ. This cannot be undone.
        </p>
      </div>
    </Modal>
  );
}
