/**
 * Single source of truth for ticket operations.
 * Used by BOTH the REST API (web dashboard) and the MCP tools (Claude),
 * so every change goes through the same validation and the same database.
 */
import { pool } from "../db/pool.js";
import {
  createTicketSchema,
  listTicketsSchema,
  ticketIdSchema,
  updateTicketSchema,
  type DashboardStats,
  type Source,
  type Ticket,
} from "./schema.js";

export class NotFoundError extends Error {
  constructor(id: number) {
    super(`Ticket ${id} not found`);
    this.name = "NotFoundError";
  }
}

const COLUMNS = `id, title, description, customer_name, customer_email, priority, status,
  category, assignee, source, created_at, updated_at, resolved_at`;

const ORDER_BY: Record<string, string> = {
  newest: "created_at DESC, id DESC",
  oldest: "created_at ASC, id ASC",
  updated: "updated_at DESC, id DESC",
  priority: `CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, created_at DESC`,
};

export async function createTicket(input: unknown, source: Source): Promise<Ticket> {
  const data = createTicketSchema.parse(input);
  const { rows } = await pool.query<Ticket>(
    `INSERT INTO tickets (title, description, customer_name, customer_email, priority, status,
       category, assignee, source, resolved_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CASE WHEN $6 = 'resolved' THEN now() END)
     RETURNING ${COLUMNS}`,
    [data.title, data.description, data.customer_name, data.customer_email,
     data.priority, data.status, data.category, data.assignee, source],
  );
  return rows[0]!;
}

export async function getTicket(rawId: unknown): Promise<Ticket> {
  const id = ticketIdSchema.parse(rawId);
  const { rows } = await pool.query<Ticket>(`SELECT ${COLUMNS} FROM tickets WHERE id = $1`, [id]);
  if (!rows[0]) throw new NotFoundError(id);
  return rows[0];
}

export async function listTickets(
  input: unknown = {},
): Promise<{ items: Ticket[]; total: number; limit: number; offset: number }> {
  const f = listTicketsSchema.parse(input ?? {});
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  if (f.search) {
    // Escape LIKE wildcards so a search for "50%" matches literally.
    const p = add(`%${f.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    const clauses = [
      `title ILIKE ${p}`, `description ILIKE ${p}`, `customer_name ILIKE ${p}`,
      `customer_email ILIKE ${p}`, `category ILIKE ${p}`, `assignee ILIKE ${p}`,
    ];
    // Also match ticket numbers like "1001", "#1001" or "RIQ-1001".
    const idMatch = f.search.match(/^(?:RIQ-)?#?(\d{1,9})$/i);
    if (idMatch) clauses.push(`id = ${add(Number(idMatch[1]))}`);
    where.push(`(${clauses.join(" OR ")})`);
  }
  if (f.status) where.push(`status = ${add(f.status)}`);
  if (f.priority) where.push(`priority = ${add(f.priority)}`);
  if (f.source) where.push(`source = ${add(f.source)}`);

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const count = await pool.query<{ count: string }>(`SELECT count(*) FROM tickets ${whereSql}`, params);
  const limitP = add(f.limit);
  const offsetP = add(f.offset);
  const { rows } = await pool.query<Ticket>(
    `SELECT ${COLUMNS} FROM tickets ${whereSql}
     ORDER BY ${ORDER_BY[f.sort]} LIMIT ${limitP} OFFSET ${offsetP}`,
    params,
  );
  return { items: rows, total: Number(count.rows[0]!.count), limit: f.limit, offset: f.offset };
}

export async function updateTicket(rawId: unknown, input: unknown): Promise<Ticket> {
  const id = ticketIdSchema.parse(rawId);
  const data = updateTicketSchema.parse(input);
  const params: unknown[] = [];
  const add = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  // Column names come from the fixed schema keys, never from user input.
  const sets = Object.entries(data)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key} = ${add(value)}`);

  if (data.status) {
    // Record when a ticket is resolved; clear it if the ticket is reopened.
    const s = add(data.status);
    sets.push(`resolved_at = CASE WHEN ${s} = 'resolved' THEN COALESCE(resolved_at, now()) ELSE NULL END`);
  }
  sets.push("updated_at = now()");

  const { rows } = await pool.query<Ticket>(
    `UPDATE tickets SET ${sets.join(", ")} WHERE id = ${add(id)} RETURNING ${COLUMNS}`,
    params,
  );
  if (!rows[0]) throw new NotFoundError(id);
  return rows[0];
}

export async function deleteTicket(rawId: unknown): Promise<{ id: number; deleted: true }> {
  const id = ticketIdSchema.parse(rawId);
  const { rowCount } = await pool.query("DELETE FROM tickets WHERE id = $1", [id]);
  if (!rowCount) throw new NotFoundError(id);
  return { id, deleted: true };
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const { rows } = await pool.query<Record<string, string>>(`
    SELECT
      count(*)                                                             AS total,
      count(*) FILTER (WHERE status = 'open')                              AS open,
      count(*) FILTER (WHERE status = 'in_progress')                       AS in_progress,
      count(*) FILTER (WHERE status = 'resolved')                          AS resolved,
      count(*) FILTER (WHERE priority = 'urgent' AND status <> 'resolved') AS urgent,
      count(*) FILTER (WHERE priority = 'low')                             AS p_low,
      count(*) FILTER (WHERE priority = 'medium')                          AS p_medium,
      count(*) FILTER (WHERE priority = 'high')                            AS p_high,
      count(*) FILTER (WHERE priority = 'urgent')                          AS p_urgent,
      count(*) FILTER (WHERE source = 'mcp')                               AS created_by_mcp
    FROM tickets`);
  const r = rows[0]!;
  const n = (k: string) => Number(r[k] ?? 0);
  return {
    total: n("total"),
    open: n("open"),
    in_progress: n("in_progress"),
    resolved: n("resolved"),
    urgent: n("urgent"),
    by_priority: { low: n("p_low"), medium: n("p_medium"), high: n("p_high"), urgent: n("p_urgent") },
    created_by_mcp: n("created_by_mcp"),
  };
}
