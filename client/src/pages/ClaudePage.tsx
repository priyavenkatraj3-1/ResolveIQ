import { Check, Copy, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "../components/States";

const TOOLS: { name: string; description: string }[] = [
  { name: "create_ticket", description: "Create a new support ticket (marked as created by Claude)." },
  { name: "list_tickets", description: "Search and filter tickets by text, status, priority and source." },
  { name: "get_ticket", description: "Fetch the full details of a single ticket." },
  { name: "update_ticket", description: "Change status, priority, assignee or any other field." },
  { name: "delete_ticket", description: "Permanently delete a ticket (Claude is told to confirm first)." },
  { name: "get_dashboard_stats", description: "Total, open, in-progress, resolved and urgent counts." },
];

function CopyBlock({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="group relative">
      <pre className="overflow-x-auto rounded-lg bg-slate-900 px-4 py-3 pr-12 text-[13px] leading-relaxed text-slate-100">
        <code>{text}</code>
      </pre>
      <button
        className="absolute top-2 right-2 rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
        onClick={() => {
          void navigator.clipboard?.writeText(text).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
        aria-label="Copy"
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function ClaudePage() {
  const endpoint = `${window.location.origin}/mcp`;

  return (
    <>
      <PageHeader
        title="Connect Claude"
        subtitle="Let Claude manage ResolveIQ tickets through the Model Context Protocol (MCP)."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">MCP endpoint (Streamable HTTP)</h2>
            <p className="mt-1 text-sm text-slate-500">
              Claude connects to this URL. Tools read and write the same PostgreSQL database as this dashboard.
            </p>
            <div className="mt-3">
              <CopyBlock text={endpoint} />
            </div>
          </section>

          <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Claude Code</h2>
            <p className="mt-1 text-sm text-slate-500">Run in your terminal:</p>
            <div className="mt-3 space-y-3">
              <CopyBlock text={`claude mcp add --transport http resolveiq ${endpoint}`} />
              <p className="text-sm text-slate-500">If the server has an MCP API key set:</p>
              <CopyBlock
                text={`claude mcp add --transport http resolveiq ${endpoint} --header "Authorization: Bearer YOUR_MCP_API_KEY"`}
              />
            </div>
          </section>

          <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Claude.ai / Claude Desktop (custom connector)</h2>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-slate-600">
              <li>Deploy ResolveIQ to a public HTTPS URL (claude.ai cannot reach localhost).</li>
              <li>
                In Claude, open <span className="font-medium">Settings → Connectors → Add custom connector</span>.
              </li>
              <li>
                Name it <span className="font-medium">ResolveIQ</span> and paste the endpoint URL above. If an API key
                is set, append <code className="rounded bg-slate-100 px-1">?key=YOUR_MCP_API_KEY</code>.
              </li>
              <li>Enable the connector in a chat and ask, e.g. “Create an urgent ticket for …”.</li>
            </ol>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Available tools</h2>
            <ul className="mt-3 space-y-3">
              {TOOLS.map((t) => (
                <li key={t.name}>
                  <code className="rounded bg-brand-50 px-1.5 py-0.5 text-xs font-medium text-brand-700">{t.name}</code>
                  <p className="mt-1 text-sm text-slate-500">{t.description}</p>
                </li>
              ))}
            </ul>
          </section>
          <section className="card flex gap-3 p-5">
            <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600" />
            <p className="text-sm text-slate-600">
              ResolveIQ contains no AI APIs or model keys. Claude does all reasoning on your own Claude plan and only
              calls these tools.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
