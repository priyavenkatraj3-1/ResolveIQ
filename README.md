# ResolveIQ

**Customer support ticket management for small businesses, with Claude built in through MCP.**

ResolveIQ is a full-stack SaaS dashboard for creating, tracking and resolving customer support tickets. It also exposes a **Model Context Protocol (MCP) server**, so Claude can create, search, update and delete the same tickets. Claude runs on *your own Claude plan*.

> **No AI inside the app.** ResolveIQ contains no AI APIs, AI SDKs or model keys. All reasoning happens in Claude, which only calls ResolveIQ's MCP tools. Those tools read and write the same PostgreSQL database as the web dashboard.

---

## Features

- **Dashboard** with total, open, in-progress, resolved and urgent (unresolved) counts, a priority breakdown, recent activity, an urgent queue, and a "created by Claude" counter. It auto-refreshes every 10 seconds, so tickets Claude creates show up live.
- **Tickets**: create, view, edit and delete, with validation in both the browser and the server.
- **Search** across subject, description, customer name and email, category, assignee and ticket number (`RIQ-1001`).
- **Filters** by status, priority and source (Dashboard or Claude), plus sorting and pagination. Filters live in the URL, so they can be shared.
- **Priorities**: Low, Medium, High, Urgent. **Statuses**: Open, In Progress, Resolved. `resolved_at` is tracked automatically.
- **Claude-created tickets** are badged and fully editable in the dashboard.
- A **Connect Claude** page with copy-paste setup commands.
- A responsive layout that works from mobile to desktop.

## Architecture

```
            ┌────────────────────────┐        ┌───────────────────────────┐
 Browser ──▶│ React + Vite dashboard │──/api─▶│                           │
            └────────────────────────┘        │  Express (Node.js, TS)    │      ┌────────────┐
                                              │   ├─ /api  REST routes ─┐ │      │            │
 Claude  ──── MCP Streamable HTTP ── /mcp ───▶│   └─ /mcp  MCP tools  ──┴─┼─────▶│ PostgreSQL │
 (your plan)                                  │        ticket service     │      │            │
                                              └───────────────────────────┘      └────────────┘
```

- Both the REST routes and the MCP tools call one module, **`server/src/tickets/service.ts`**. That module holds the validation and the parameterized SQL, so the web app and Claude always see the same data.
- The MCP server uses the official `@modelcontextprotocol/sdk` with **Streamable HTTP** in stateless mode, mounted at `/mcp`.
- In production, the single Express process serves the API, the MCP endpoint and the built dashboard from one URL.

```
ResolveIQ/
├─ client/                     React + Vite + TypeScript + Tailwind CSS v4
│  └─ src/
│     ├─ components/           Layout/sidebar, badges, modals, ticket form, toasts
│     ├─ pages/                Dashboard, Tickets, TicketDetail, Connect Claude
│     └─ lib/                  API client, types, formatting, data hook
├─ server/                     Express + TypeScript
│  ├─ src/
│  │  ├─ db/                   pg pool, migration runner, SQL migrations
│  │  ├─ tickets/              zod schemas + shared ticket service
│  │  ├─ routes/               REST API
│  │  ├─ mcp/                  MCP server (6 tools) + Streamable HTTP route
│  │  └─ middleware/           error handling
│  └─ test/e2e.test.ts         End-to-end tests (REST + real MCP client)
├─ render.yaml                 One-click Render deployment blueprint
└─ package.json                npm workspaces
```

## MCP tools

| Tool | Description |
|---|---|
| `create_ticket` | Create a ticket (title, customer name and email, optional description, priority, status, category, assignee). It is saved with `source = "mcp"`. |
| `list_tickets` | Search and filter by text, status, priority and source, with sorting and pagination. |
| `get_ticket` | Get one ticket by id. |
| `update_ticket` | Partially update any field. Only the fields you pass change. |
| `delete_ticket` | Permanently delete a ticket. It is annotated as destructive, and Claude is instructed to confirm first. |
| `get_dashboard_stats` | Total, open, in-progress, resolved and urgent counts, the per-priority breakdown, and the count of Claude-created tickets. |

Invalid input or unknown ids return MCP tool errors (`isError: true`) with readable messages. Internal errors are logged on the server and never leaked to the client.

## REST API

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Health check, including a database ping |
| GET | `/api/stats` | Dashboard counts |
| GET | `/api/tickets?search=&status=&priority=&source=&sort=&limit=&offset=` | List and search |
| POST | `/api/tickets` | Create |
| GET | `/api/tickets/:id` | Get one |
| PATCH | `/api/tickets/:id` | Partial update |
| DELETE | `/api/tickets/:id` | Delete |

Validation failures return `400 { error, details: [{ field, message }] }`, and a missing ticket returns `404`.

---

## Local setup

**Requirements:** Node.js 20+ and PostgreSQL 14+ (tested with Node 24 and PostgreSQL 16).

```bash
# 1. Install dependencies
npm install

# 2. Configure the server (this file is git-ignored, so never commit it)
cp server/.env.example server/.env
#    then edit server/.env and set DATABASE_URL, e.g.
#    DATABASE_URL=postgres://postgres:YOUR_PASSWORD@localhost:5432/resolveiq

# 3. Create the database and table (safe to re-run; it never drops data)
npm run db:migrate

# 4. Start the API (port 4000) and the dashboard (port 5173)
npm run dev
```

Open **http://localhost:5173**. The Vite dev server proxies `/api` and `/mcp` to the backend.

The server also runs pending migrations automatically when it starts.

### Environment variables (`server/.env`)

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `DATABASE_SSL` | no | `true` for hosted databases that require SSL (Neon, Supabase, external Render URL) |
| `PORT` | no | Defaults to `4000` |
| `CORS_ORIGIN` | no | Allowed browser origins in dev; defaults to `http://localhost:5173` |
| `MCP_API_KEY` | no | When set, `/mcp` requires `Authorization: Bearer <key>` or `?key=<key>`. **Set this for any public deployment.** |

## Connecting Claude

**Claude Code** (works against localhost):

```bash
claude mcp add --transport http resolveiq http://localhost:4000/mcp
# with an API key:
claude mcp add --transport http resolveiq https://YOUR-APP.onrender.com/mcp --header "Authorization: Bearer YOUR_MCP_API_KEY"
```

**Claude.ai / Claude Desktop custom connector** (needs a public HTTPS URL):
Go to Settings → Connectors → Add custom connector, and use the URL `https://YOUR-APP.onrender.com/mcp?key=YOUR_MCP_API_KEY`.

Then try prompts like:
- "Create an urgent ticket for Rahul Mehta (rahul@example.com): his card was declined at checkout."
- "Show me all open urgent tickets."
- "Mark RIQ-1003 as in progress and assign it to Priya."
- "Give me today's support dashboard stats."

You can test the MCP server without Claude using the MCP Inspector: `npx @modelcontextprotocol/inspector`. Choose the "Streamable HTTP" transport with URL `http://localhost:4000/mcp`.

## Testing

```bash
npm run typecheck          # TypeScript checks (server + client)
npm run build              # production build
npm run dev -w server      # terminal 1: start the API against your database
npm run test:e2e -w server # terminal 2: end-to-end tests
```

The end-to-end suite runs against the real running server and database. It covers REST CRUD, validation, search, filters, and every MCP tool through a real MCP client (`StreamableHTTPClientTransport`). It also checks that edits are shared both ways between the dashboard and MCP. It deletes only the tickets it created.

## Deployment (Render)

`render.yaml` defines one Node web service and one PostgreSQL database.

1. Push the repository to GitHub.
2. In Render, choose **New → Blueprint** and select the repository. Render creates the database, generates a random `MCP_API_KEY`, builds with `npm ci --include=dev && npm run build`, and starts with `npm start`.
3. Once it's live, open `https://YOUR-APP.onrender.com`. `/api/health` should report `"database": "connected"`.
4. Copy `MCP_API_KEY` from the service's Environment tab and connect Claude as described above.

Notes:
- Render's free instances sleep when idle, so the first request can take around 30 seconds. Free PostgreSQL databases expire after 30 days. Use a paid plan or an external database (such as Neon) for anything longer-lived.
- **Any other Node host** works too (Railway, Fly.io, a VPS). Run `npm ci --include=dev && npm run build`, then run `npm start` with `NODE_ENV=production`, `DATABASE_URL` and `MCP_API_KEY` set. If the database requires SSL, set `DATABASE_SSL=true`.

## Security notes

- Secrets live only in environment variables. `.env` files are git-ignored.
- All SQL is parameterized. Every input is validated with zod on the server.
- `helmet` security headers are on, and requests are capped at 1 MB of JSON.
- The MCP endpoint can be protected with `MCP_API_KEY`, compared in constant time.
- The web dashboard has no user login yet. Protect the deployment URL, or add authentication, before storing real customer data publicly.
