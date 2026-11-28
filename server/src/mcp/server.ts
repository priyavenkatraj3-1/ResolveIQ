/**
 * ResolveIQ MCP server.
 *
 * Exposes ticket operations as MCP tools so that Claude (running on the user's
 * own Claude plan) can create, read, update and delete tickets. There is NO AI
 * model call in here - Claude does the reasoning on its side and calls these
 * tools. Every tool goes through the same ticket service (and therefore the same
 * PostgreSQL database) as the web dashboard.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z, ZodError } from "zod";
import { PRIORITIES, SORTS, SOURCES, STATUSES } from "../tickets/schema.js";
import * as tickets from "../tickets/service.js";

function ok(data: unknown, summary: string): CallToolResult {
  return {
    content: [{ type: "text", text: `${summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data as Record<string, unknown>,
  };
}

function fail(err: unknown): CallToolResult {
  let message: string;
  if (err instanceof ZodError) {
    message = `Validation failed: ${err.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ")}`;
  } else if (err instanceof tickets.NotFoundError) {
    message = err.message;
  } else {
    console.error("[mcp] tool error", err);
    message = "Internal server error while accessing the ticket database.";
  }
  return { isError: true, content: [{ type: "text", text: message }] };
}

async function run(fn: () => Promise<CallToolResult>): Promise<CallToolResult> {
  try {
    return await fn();
  } catch (err) {
    return fail(err);
  }
}

const ticketNumber = (id: number) => `RIQ-${id}`;

const idParam = z.number().int().positive().describe("Numeric ticket id, e.g. 1001 for RIQ-1001");
const priority = z.enum(PRIORITIES).describe("low | medium | high | urgent");
const status = z.enum(STATUSES).describe("open | in_progress | resolved");

export function createMcpServer(): McpServer {
  const server = new McpServer(
    { name: "resolveiq", version: "0.1.0", title: "ResolveIQ Support Tickets" },
    {
      instructions:
        "ResolveIQ is a customer support ticket system. Use these tools to manage real tickets stored in " +
        "the ResolveIQ PostgreSQL database. Ticket ids are integers (displayed as RIQ-<id>). " +
        "Priorities: low, medium, high, urgent. Statuses: open, in_progress, resolved. " +
        "Call list_tickets or get_ticket before updating if you are unsure of a ticket's current state. " +
        "delete_ticket is permanent - confirm with the user first.",
    },
  );

  server.registerTool(
    "create_ticket",
    {
      title: "Create ticket",
      description:
        "Create a new customer support ticket in ResolveIQ. Returns the created ticket including its id.",
      inputSchema: {
        title: z.string().min(1).max(200).describe("Short summary of the customer's issue"),
        description: z.string().max(10_000).optional().describe("Full details of the issue"),
        customer_name: z.string().min(1).max(120).describe("Customer's name"),
        customer_email: z.string().max(254).describe("Customer's email address"),
        priority: priority.optional().describe("Defaults to medium"),
        status: status.optional().describe("Defaults to open"),
        category: z.string().max(60).optional().describe("e.g. Billing, Technical, Account, Shipping"),
        assignee: z.string().max(120).optional().describe("Support agent the ticket is assigned to"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    async (args) =>
      run(async () => {
        const t = await tickets.createTicket(args, "mcp");
        return ok(t, `Created ticket ${ticketNumber(t.id)}: "${t.title}" (${t.priority}, ${t.status}).`);
      }),
  );

  server.registerTool(
    "list_tickets",
    {
      title: "List tickets",
      description:
        "Search and filter support tickets. 'search' matches title, description, customer name/email, " +
        "category, assignee and ticket number. Returns a page of tickets plus the total match count.",
      inputSchema: {
        search: z.string().max(200).optional(),
        status: status.optional(),
        priority: priority.optional(),
        source: z.enum(SOURCES).optional().describe("web = created in dashboard, mcp = created by Claude"),
        sort: z.enum(SORTS).optional().describe("newest (default) | oldest | updated | priority"),
        limit: z.number().int().min(1).max(100).optional().describe("Page size, default 25"),
        offset: z.number().int().min(0).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      run(async () => {
        const result = await tickets.listTickets(args);
        return ok(result, `Found ${result.total} matching ticket(s); returning ${result.items.length}.`);
      }),
  );

  server.registerTool(
    "get_ticket",
    {
      title: "Get ticket",
      description: "Get the full details of one ticket by its numeric id.",
      inputSchema: { id: idParam },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) =>
      run(async () => {
        const t = await tickets.getTicket(id);
        return ok(t, `Ticket ${ticketNumber(t.id)}: "${t.title}".`);
      }),
  );

  server.registerTool(
    "update_ticket",
    {
      title: "Update ticket",
      description:
        "Update one or more fields of an existing ticket (e.g. change status, priority, assignee). " +
        "Only the fields you pass are changed. Pass null for category/assignee to clear them.",
      inputSchema: {
        id: idParam,
        title: z.string().min(1).max(200).optional(),
        description: z.string().max(10_000).optional(),
        customer_name: z.string().min(1).max(120).optional(),
        customer_email: z.string().max(254).optional(),
        priority: priority.optional(),
        status: status.optional(),
        category: z.string().max(60).nullable().optional(),
        assignee: z.string().max(120).nullable().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ id, ...changes }) =>
      run(async () => {
        const t = await tickets.updateTicket(id, changes);
        return ok(t, `Updated ticket ${ticketNumber(t.id)} (now ${t.priority}, ${t.status}).`);
      }),
  );

  server.registerTool(
    "delete_ticket",
    {
      title: "Delete ticket",
      description: "Permanently delete a ticket. This cannot be undone - confirm with the user first.",
      inputSchema: { id: idParam },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
    },
    async ({ id }) =>
      run(async () => {
        const result = await tickets.deleteTicket(id);
        return ok(result, `Deleted ticket ${ticketNumber(result.id)}.`);
      }),
  );

  server.registerTool(
    "get_dashboard_stats",
    {
      title: "Get dashboard stats",
      description:
        "Get ticket counts: total, open, in_progress, resolved, urgent (unresolved urgent tickets), " +
        "a breakdown by priority, and how many tickets were created via MCP.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () =>
      run(async () => {
        const stats = await tickets.getDashboardStats();
        return ok(
          stats,
          `${stats.total} total: ${stats.open} open, ${stats.in_progress} in progress, ` +
            `${stats.resolved} resolved, ${stats.urgent} urgent unresolved.`,
        );
      }),
  );

  return server;
}
