/**
 * End-to-end tests against a RUNNING ResolveIQ server and its real PostgreSQL database.
 *
 *   npm run dev -w server              (in one terminal)
 *   npm run test:e2e -w server         (in another)
 *
 * Optional env: BASE_URL (default http://localhost:4000), MCP_API_KEY.
 * The tests only delete tickets they created themselves.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import "dotenv/config";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:4000";
const API_KEY = process.env.MCP_API_KEY || undefined;
const RUN_TAG = `e2e-${Date.now()}`;
const createdIds = new Set<number>();

async function rest(path: string, init: RequestInit = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

type ToolResult = { isError?: boolean; content: { type: string; text?: string }[]; structuredContent?: any };

let mcp: Client;
async function callTool(name: string, args: Record<string, unknown> = {}): Promise<ToolResult> {
  return (await mcp.callTool({ name, arguments: args })) as ToolResult;
}

before(async () => {
  const health = await rest("/api/health");
  assert.equal(health.status, 200, `Server not reachable at ${BASE_URL} - start it first`);
  mcp = new Client({ name: "resolveiq-e2e", version: "1.0.0" });
  await mcp.connect(
    new StreamableHTTPClientTransport(new URL(`${BASE_URL}/mcp`), {
      requestInit: API_KEY ? { headers: { Authorization: `Bearer ${API_KEY}` } } : undefined,
    }),
  );
});

after(async () => {
  for (const id of createdIds) await rest(`/api/tickets/${id}`, { method: "DELETE" });
  await mcp?.close();
});

describe("REST API (web dashboard)", () => {
  let id: number;

  test("creates a ticket", async () => {
    const { status, body } = await rest("/api/tickets", {
      method: "POST",
      body: JSON.stringify({
        title: `Invoice download fails ${RUN_TAG}`,
        description: "PDF link returns 404",
        customer_name: "Asha Rao",
        customer_email: "ASHA@example.com",
        priority: "high",
        category: "Billing",
      }),
    });
    assert.equal(status, 201);
    assert.equal(body.source, "web");
    assert.equal(body.status, "open");
    assert.equal(body.customer_email, "asha@example.com");
    id = body.id;
    createdIds.add(id);
  });

  test("rejects invalid input with field errors", async () => {
    const { status, body } = await rest("/api/tickets", {
      method: "POST",
      body: JSON.stringify({ title: "", customer_name: "X", customer_email: "not-an-email", priority: "critical" }),
    });
    assert.equal(status, 400);
    const fields = body.details.map((d: { field: string }) => d.field);
    assert.ok(fields.includes("title"));
    assert.ok(fields.includes("customer_email"));
    assert.ok(fields.includes("priority"));
  });

  test("rejects malformed JSON", async () => {
    const { status } = await rest("/api/tickets", { method: "POST", body: "{bad json" });
    assert.equal(status, 400);
  });

  test("gets, updates and tracks resolution", async () => {
    const got = await rest(`/api/tickets/${id}`);
    assert.equal(got.status, 200);
    const upd = await rest(`/api/tickets/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "resolved", assignee: "Priya" }),
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.body.status, "resolved");
    assert.equal(upd.body.assignee, "Priya");
    assert.ok(upd.body.resolved_at);
    const reopened = await rest(`/api/tickets/${id}`, { method: "PATCH", body: JSON.stringify({ status: "open" }) });
    assert.equal(reopened.body.resolved_at, null);
  });

  test("rejects empty update", async () => {
    const { status } = await rest(`/api/tickets/${id}`, { method: "PATCH", body: "{}" });
    assert.equal(status, 400);
  });

  test("searches and filters", async () => {
    const bySearch = await rest(`/api/tickets?search=${encodeURIComponent(RUN_TAG)}`);
    assert.equal(bySearch.body.total, 1);
    const byNumber = await rest(`/api/tickets?search=RIQ-${id}`);
    assert.ok(byNumber.body.items.some((t: { id: number }) => t.id === id));
    const filtered = await rest(`/api/tickets?search=${RUN_TAG}&priority=high&status=open&source=web`);
    assert.equal(filtered.body.total, 1);
    const none = await rest(`/api/tickets?search=${RUN_TAG}&priority=low`);
    assert.equal(none.body.total, 0);
    const badFilter = await rest(`/api/tickets?status=bogus`);
    assert.equal(badFilter.status, 400);
  });

  test("returns 404 for missing ticket and 400 for bad id", async () => {
    assert.equal((await rest("/api/tickets/999999999")).status, 404);
    assert.equal((await rest("/api/tickets/abc")).status, 400);
  });
});

describe("MCP server (Claude)", () => {
  let mcpId: number;

  test("exposes all six tools", async () => {
    const { tools } = await mcp.listTools();
    const names = tools.map((t) => t.name).sort();
    assert.deepEqual(names, [
      "create_ticket",
      "delete_ticket",
      "get_dashboard_stats",
      "get_ticket",
      "list_tickets",
      "update_ticket",
    ]);
  });

  test("create_ticket writes to the shared database (visible via REST)", async () => {
    const res = await callTool("create_ticket", {
      title: `Card declined at checkout ${RUN_TAG}`,
      customer_name: "Rahul Mehta",
      customer_email: "rahul@example.com",
      priority: "urgent",
      category: "Payments",
    });
    assert.ok(!res.isError, res.content[0]?.text);
    mcpId = res.structuredContent.id;
    createdIds.add(mcpId);
    assert.equal(res.structuredContent.source, "mcp");

    const viaRest = await rest(`/api/tickets/${mcpId}`);
    assert.equal(viaRest.status, 200);
    assert.equal(viaRest.body.source, "mcp");
    assert.equal(viaRest.body.priority, "urgent");
  });

  test("web edits to a Claude-created ticket are visible to MCP get_ticket", async () => {
    await rest(`/api/tickets/${mcpId}`, { method: "PATCH", body: JSON.stringify({ status: "in_progress" }) });
    const res = await callTool("get_ticket", { id: mcpId });
    assert.equal(res.structuredContent.status, "in_progress");
  });

  test("update_ticket and list_tickets", async () => {
    const upd = await callTool("update_ticket", { id: mcpId, priority: "high", assignee: "Claude Desk" });
    assert.ok(!upd.isError);
    assert.equal(upd.structuredContent.priority, "high");
    const list = await callTool("list_tickets", { search: RUN_TAG, source: "mcp" });
    assert.equal(list.structuredContent.total, 1);
    assert.equal(list.structuredContent.items[0].assignee, "Claude Desk");
  });

  test("get_dashboard_stats matches REST stats", async () => {
    const res = await callTool("get_dashboard_stats");
    const viaRest = await rest("/api/stats");
    assert.deepEqual(res.structuredContent, viaRest.body);
    assert.ok(res.structuredContent.created_by_mcp >= 1);
  });

  test("returns tool errors for invalid input and missing tickets", async () => {
    const bad = await callTool("create_ticket", { title: "x", customer_name: "y", customer_email: "nope" });
    assert.equal(bad.isError, true);
    assert.match(bad.content[0]!.text!, /email/i);
    const missing = await callTool("get_ticket", { id: 999999999 });
    assert.equal(missing.isError, true);
    assert.match(missing.content[0]!.text!, /not found/i);
  });

  test("delete_ticket removes it from the shared database", async () => {
    const res = await callTool("delete_ticket", { id: mcpId });
    assert.ok(!res.isError);
    createdIds.delete(mcpId);
    assert.equal((await rest(`/api/tickets/${mcpId}`)).status, 404);
  });
});
