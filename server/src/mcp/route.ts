/**
 * Streamable HTTP transport for the ResolveIQ MCP server, mounted at /mcp.
 *
 * Runs in stateless mode: each POST gets a fresh McpServer + transport, which
 * suits horizontally-scaled / serverless hosting and needs no session store.
 */
import { timingSafeEqual } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { Router, type RequestHandler } from "express";
import { config } from "../config.js";
import { createMcpServer } from "./server.js";

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * Optional shared-secret protection. When MCP_API_KEY is set, the client must send
 * "Authorization: Bearer <key>" (Claude Code, MCP Inspector) or append ?key=<key>
 * to the URL (for clients such as claude.ai custom connectors that only take a URL).
 */
const requireApiKey: RequestHandler = (req, res, next) => {
  if (!config.mcpApiKey) return next();
  const header = req.header("authorization") ?? "";
  const bearer = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  const queryKey = typeof req.query.key === "string" ? req.query.key : "";
  if ((bearer && safeEqual(bearer, config.mcpApiKey)) || (queryKey && safeEqual(queryKey, config.mcpApiKey))) {
    return next();
  }
  res.status(401).json({
    jsonrpc: "2.0",
    error: { code: -32001, message: "Unauthorized: missing or invalid MCP API key" },
    id: null,
  });
};

export const mcpRouter = Router();

mcpRouter.post("/", requireApiKey, async (req, res) => {
  const server = createMcpServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("[mcp] request failed", err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal server error" },
        id: null,
      });
    }
  }
});

// Stateless server: no server-initiated SSE stream and no sessions to delete.
const methodNotAllowed: RequestHandler = (_req, res) => {
  res.status(405).set("Allow", "POST").json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Method not allowed. Use POST." },
    id: null,
  });
};
mcpRouter.get("/", methodNotAllowed);
mcpRouter.delete("/", methodNotAllowed);
