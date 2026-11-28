import type { DashboardStats, Ticket, TicketFilters, TicketInput, TicketList } from "./types";

export interface FieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  status: number;
  details: FieldError[];
  constructor(message: string, status: number, details: FieldError[] = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
  } catch {
    throw new ApiError("Cannot reach the ResolveIQ server. Is it running?", 0);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(body?.error ?? `Request failed (${res.status})`, res.status, body?.details ?? []);
  }
  return body as T;
}

export const api = {
  stats: () => request<DashboardStats>("/stats"),

  listTickets: (filters: TicketFilters = {}) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== "") params.set(key, String(value));
    }
    const qs = params.toString();
    return request<TicketList>(`/tickets${qs ? `?${qs}` : ""}`);
  },

  getTicket: (id: number) => request<Ticket>(`/tickets/${id}`),

  createTicket: (input: TicketInput) =>
    request<Ticket>("/tickets", { method: "POST", body: JSON.stringify(input) }),

  updateTicket: (id: number, input: Partial<TicketInput>) =>
    request<Ticket>(`/tickets/${id}`, { method: "PATCH", body: JSON.stringify(input) }),

  deleteTicket: (id: number) => request<{ id: number; deleted: true }>(`/tickets/${id}`, { method: "DELETE" }),
};
