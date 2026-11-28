import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { config } from "./config.js";
import { pool } from "./db/pool.js";
import { runMigrations } from "./db/migrate.js";
import { errorHandler, notFoundHandler } from "./middleware/errors.js";
import { apiRouter } from "./routes/tickets.js";
import { mcpRouter } from "./mcp/route.js";

const here = dirname(fileURLToPath(import.meta.url));
const clientDist = join(here, "..", "..", "client", "dist");

async function main() {
  await runMigrations();

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1); // correct client IPs/protocol behind a hosting proxy
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // Only force HTTPS sub-requests when deployed behind HTTPS.
          upgradeInsecureRequests: config.isProduction ? [] : null,
        },
      },
    }),
  );
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", async (_req, res) => {
    await pool.query("SELECT 1");
    res.json({ status: "ok", service: "ResolveIQ", database: "connected" });
  });

  app.use("/api", apiRouter);
  app.use("/api", notFoundHandler);

  // MCP endpoint for Claude (Streamable HTTP). Same ticket service, same database.
  app.use("/mcp", mcpRouter);

  // Production: serve the built React dashboard from the same origin.
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist, { index: false, maxAge: "1h" }));
    app.get(/^\/(?!api\/|mcp).*/, (_req, res) => {
      res.sendFile(join(clientDist, "index.html"));
    });
  }

  app.use(errorHandler);

  const server = app.listen(config.port, () => {
    console.log(`[ResolveIQ] server listening on http://localhost:${config.port}`);
  });

  const shutdown = () => {
    console.log("[ResolveIQ] shutting down");
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[ResolveIQ] failed to start:", err);
  process.exit(1);
});
