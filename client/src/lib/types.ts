export const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const STATUSES = ["open", "in_progress", "resolved"] as const;
export const SOURCES = ["web", "mcp"] as const;
export const SORTS = ["newest", "oldest", "updated", "priority"] as const;

export type Priority = (typeof PRIORITIES)[number];
export type Status = (typeof STATUSES)[number];
export type Source = (typeof SOURCES)[number];
export type Sort = (typeof SORTS)[number];

export interface Ticket {
  id: number;
  title: string;
  description: string;
  customer_name: string;
  customer_email: string;
  priority: Priority;
  status: Status;
  category: string | null;
  assignee: string | null;
  source: Source;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

export interface TicketList {
  items: Ticket[];
  total: number;
  limit: number;
  offset: number;
}

export interface DashboardStats {
  total: number;
  open: number;
  in_progress: number;
  resolved: number;
  urgent: number;
  by_priority: Record<Priority, number>;
  created_by_mcp: number;
}

export interface TicketInput {
  title: string;
  description: string;
  customer_name: string;
  customer_email: string;
  priority: Priority;
  status: Status;
  category: string | null;
  assignee: string | null;
}

export interface TicketFilters {
  search?: string;
  status?: Status;
  priority?: Priority;
  source?: Source;
  sort?: Sort;
  limit?: number;
  offset?: number;
}
