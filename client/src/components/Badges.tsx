import { Bot, Monitor } from "lucide-react";
import { PRIORITY_LABEL, SOURCE_LABEL, STATUS_LABEL } from "../lib/format";
import type { Priority, Source, Status } from "../lib/types";

const base = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset";

const STATUS_STYLE: Record<Status, string> = {
  open: "bg-sky-50 text-sky-700 ring-sky-600/20",
  in_progress: "bg-amber-50 text-amber-800 ring-amber-600/20",
  resolved: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
};

const STATUS_DOT: Record<Status, string> = {
  open: "bg-sky-500",
  in_progress: "bg-amber-500",
  resolved: "bg-emerald-500",
};

const PRIORITY_STYLE: Record<Priority, string> = {
  low: "bg-slate-50 text-slate-600 ring-slate-500/20",
  medium: "bg-blue-50 text-blue-700 ring-blue-600/20",
  high: "bg-orange-50 text-orange-700 ring-orange-600/20",
  urgent: "bg-red-50 text-red-700 ring-red-600/25",
};

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`${base} ${STATUS_STYLE[status]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span className={`${base} ${PRIORITY_STYLE[priority]}`}>
      {priority === "urgent" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />}
      {PRIORITY_LABEL[priority]}
    </span>
  );
}

export function SourceBadge({ source }: { source: Source }) {
  const Icon = source === "mcp" ? Bot : Monitor;
  const style =
    source === "mcp" ? "bg-violet-50 text-violet-700 ring-violet-600/20" : "bg-slate-50 text-slate-600 ring-slate-500/20";
  return (
    <span className={`${base} ${style}`} title={source === "mcp" ? "Created by Claude via MCP" : "Created in the dashboard"}>
      <Icon className="h-3 w-3" />
      {SOURCE_LABEL[source]}
    </span>
  );
}
