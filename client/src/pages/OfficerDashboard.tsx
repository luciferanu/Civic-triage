import { SEVERITIES, TICKET_STATUSES, type Severity, type TicketStatus } from "@civic/shared";
import { Copy } from "lucide-react";
import { useCallback, useState } from "react";
import { listTickets } from "../api";
import { label, SeverityBadge, Sla, StatusBadge } from "../components/Badges";
import { IssueMap } from "../components/Map";
import { TicketDrawer } from "../components/TicketDrawer";
import { usePoll } from "../usePoll";

export function OfficerDashboard() {
  const [severity, setSeverity] = useState<Severity | "">("");
  const [status, setStatus] = useState<TicketStatus | "">("");
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(
    () => listTickets({ severity: severity || undefined, status: status || undefined }),
    [severity, status],
  );
  const { data, error, refresh } = usePoll(load);
  const tickets = data?.tickets ?? [];
  const close = useCallback(() => setSelected(null), []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium">Severity
          <select className="input mt-1" value={severity} onChange={(e) => setSeverity(e.target.value as Severity | "")}>
            <option value="">All</option>
            {SEVERITIES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">Status
          <select className="input mt-1" value={status} onChange={(e) => setStatus(e.target.value as TicketStatus | "")}>
            <option value="">All</option>
            {TICKET_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
        </label>
        <p className="pb-2 text-sm text-slate-600">{data ? `${tickets.length} ticket(s)` : "Loading…"}</p>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3"><IssueMap tickets={tickets} selectedId={selected} onSelect={setSelected} /></div>
        <ul className="max-h-[36rem] space-y-2 overflow-y-auto lg:col-span-2">
          {data && tickets.length === 0 && <li className="card text-sm text-slate-500">No tickets match these filters.</li>}
          {tickets.map((t) => (
            <li key={t.id}>
              <button onClick={() => setSelected(t.id)} className={`card w-full space-y-1.5 text-left hover:border-teal-600 ${t.id === selected ? "border-teal-600" : ""}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{t.title}</span>
                  <SeverityBadge severity={t.severity} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={t.status} />
                  {t.duplicateOf && <span className="inline-flex items-center gap-1 text-xs text-slate-600"><Copy className="size-3" /> duplicate</span>}
                  <Sla ticket={t} />
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {selected && <TicketDrawer id={selected} onSelect={setSelected} onClose={close} onChanged={refresh} />}
    </div>
  );
}
