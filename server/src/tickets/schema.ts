import { z } from "zod";

export const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const STATUSES = ["open", "in_progress", "resolved"] as const;
export const SOURCES = ["web", "mcp"] as const;
export const SORTS = ["newest", "oldest", "updated", "priority"] as const;

export type Priority = (typeof PRIORITIES)[number];
export type Status = (typeof STATUSES)[number];
export type Source = (typeof SOURCES)[number];

const optionalText = (max: number) =>
  z.string().trim().max(max).nullish().transform((v) => (v ? v : null));

export const createTicketSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  description: z.string().trim().max(10_000).default(""),
  customer_name: z.string().trim().min(1, "Customer name is required").max(120),
  customer_email: z.string().trim().toLowerCase().pipe(z.email("Invalid email address")),
  priority: z.enum(PRIORITIES).default("medium"),
  status: z.enum(STATUSES).default("open"),
  category: optionalText(60),
  assignee: optionalText(120),
});

export const updateTicketSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(10_000),
    customer_name: z.string().trim().min(1).max(120),
    customer_email: z.string().trim().toLowerCase().pipe(z.email("Invalid email address")),
    priority: z.enum(PRIORITIES),
    status: z.enum(STATUSES),
    category: optionalText(60),
    assignee: optionalText(120),
  })
  .partial()
  .refine((obj) => Object.values(obj).some((v) => v !== undefined), {
    message: "Provide at least one field to update",
  });

export const listTicketsSchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  source: z.enum(SOURCES).optional(),
  sort: z.enum(SORTS).default("newest"),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

export const ticketIdSchema = z.coerce.number().int().positive();

export type CreateTicketInput = z.input<typeof createTicketSchema>;
export type UpdateTicketInput = z.output<typeof updateTicketSchema>;
export type ListTicketsInput = z.input<typeof listTicketsSchema>;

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
  source: Source; // "web" or "mcp", so you can see which tickets Claude created
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

export interface DashboardStats {
  total: number;
  open: number;
  in_progress: number;
  resolved: number;
  urgent: number; // urgent tickets that are not yet resolved
  by_priority: Record<Priority, number>;
  created_by_mcp: number;
}
