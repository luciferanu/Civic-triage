import type { Severity, Ticket, TicketStatus } from "@civic/shared";
import { Clock } from "lucide-react";

export const SEVERITY_COLORS: Record<Severity, string> = {
  CRITICAL: "#b91c1c", HIGH: "#ea580c", MEDIUM: "#ca8a04", LOW: "#15803d",
};
export const UNTRIAGED_COLOR = "#64748b";

const STATUS_STYLES: Record<TicketStatus, string> = {
  PENDING_TRIAGE: "bg-slate-100 text-slate-700", TRIAGED: "bg-sky-100 text-sky-800",
  IN_PROGRESS: "bg-amber-100 text-amber-800", RESOLVED: "bg-emerald-100 text-emerald-800",
};

export const label = (value: string) => value.replaceAll("_", " ");

export function SeverityBadge({ severity }: { severity: Severity | null }) {
  return (
    <span className="rounded-full px-2 py-0.5 text-xs font-semibold text-white"
      style={{ backgroundColor: severity ? SEVERITY_COLORS[severity] : UNTRIAGED_COLOR }}>
      {severity ?? "UNRATED"}
    </span>
  );
}

export function StatusBadge({ status }: { status: TicketStatus }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}>{label(status)}</span>;
}

export function Sla({ ticket }: { ticket: Ticket }) {
  if (!ticket.slaDeadline) return <span className="text-xs text-slate-500">SLA set after triage</span>;
  const deadline = new Date(ticket.slaDeadline);
  const overdue = ticket.status !== "RESOLVED" && deadline.getTime() < Date.now();
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${overdue ? "font-semibold text-red-700" : "text-slate-600"}`}>
      <Clock className="size-3.5" /> {overdue ? "Overdue since" : "Due"} {deadline.toLocaleString()}
    </span>
  );
}
