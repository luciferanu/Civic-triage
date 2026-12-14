import { STATUS_TRANSITIONS, type TicketStatus } from "@civic/shared";
import { Bot, BookOpen, Copy, X } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { getTicket, updateStatus } from "../api";
import { usePoll } from "../usePoll";
import { label, SeverityBadge, Sla, StatusBadge } from "./Badges";

const Section = ({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) => (
  <section className="space-y-2">
    <h3 className="flex items-center gap-2 text-sm font-semibold">{icon}{title}</h3>
    {children}
  </section>
);

export function TicketDrawer({ id, onSelect, onClose, onChanged }: {
  id: string; onSelect: (id: string) => void; onClose: () => void; onChanged: () => void;
}) {
  const load = useCallback(() => getTicket(id), [id]);
  const { data, error, refresh } = usePoll(load);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setActionError(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [id, onClose]);

  async function move(status: TicketStatus) {
    setBusy(true);
    setActionError(null);
    try {
      await updateStatus(id, status);
      refresh();
      onChanged();
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const ticket = data?.ticket;
  const related = data ? [...(data.parent ? [data.parent] : []), ...data.duplicates] : [];

  return (
    <aside role="dialog" aria-label="Ticket detail"
      className="fixed inset-y-0 right-0 z-50 w-full max-w-md space-y-5 overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-2xl">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold break-words">{ticket?.title ?? "Loading…"}</h2>
        <button onClick={onClose} aria-label="Close" className="rounded p-1 hover:bg-slate-100"><X className="size-5" /></button>
      </div>
      {(error || actionError) && <p className="text-sm text-red-700">{actionError ?? error}</p>}
      {ticket && data && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <SeverityBadge severity={ticket.severity} />
            <StatusBadge status={ticket.status} />
            {ticket.department && <span className="text-xs text-slate-600">{label(ticket.department)}</span>}
          </div>
          <Sla ticket={ticket} />
          <p className="text-sm break-words whitespace-pre-wrap">{ticket.description}</p>
          {data.photoUrl && <img src={data.photoUrl} alt="Submitted by citizen" className="max-h-64 w-full rounded-lg object-contain" />}

          <div className="flex gap-2">
            {STATUS_TRANSITIONS[ticket.status].map((next) => (
              <button key={next} className="btn" disabled={busy} onClick={() => void move(next)}>Mark {label(next).toLowerCase()}</button>
            ))}
          </div>

          <Section title="AI reasoning" icon={<Bot className="size-4" />}>
            {ticket.triageError && <p className="rounded bg-amber-50 p-2 text-xs text-amber-900">{ticket.triageError}</p>}
            {ticket.reasoning ? (
              <>
                <p className="text-sm">{ticket.reasoning}</p>
                <p className="text-sm"><strong>Recommended:</strong> {ticket.recommendedAction}</p>
                {ticket.visionSummary && <p className="text-sm"><strong>Photo:</strong> {ticket.visionSummary}</p>}
                <p className="text-xs text-slate-500">Engine: {ticket.triageMode}</p>
              </>
            ) : <p className="text-sm text-slate-500">Waiting for the triage worker.</p>}
          </Section>

          <Section title="Cited SOP rules" icon={<BookOpen className="size-4" />}>
            {data.citedSops.length === 0 && <p className="text-sm text-slate-500">None cited.</p>}
            {data.citedSops.map((sop) => (
              <details key={sop.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                <summary className="cursor-pointer font-medium">{sop.id}: {sop.title}</summary>
                <p className="mt-2 text-xs text-slate-500">{label(sop.department)} · base {sop.baseSeverity} · {sop.slaHours} h SLA</p>
                <p className="mt-2 whitespace-pre-wrap">{sop.content}</p>
              </details>
            ))}
          </Section>

          <Section title="Linked duplicates" icon={<Copy className="size-4" />}>
            {ticket.duplicateOf && ticket.duplicateDistanceM !== null && (
              <p className="text-xs text-slate-500">
                Matched {Math.round(ticket.duplicateDistanceM)} m away, similarity {ticket.duplicateSimilarity?.toFixed(2)}
              </p>
            )}
            {related.length === 0 && <p className="text-sm text-slate-500">No linked reports.</p>}
            {related.map((t) => (
              <button key={t.id} onClick={() => onSelect(t.id)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 p-2 text-left text-sm hover:bg-slate-50">
                <span className="truncate">{t.id === ticket.duplicateOf ? "Parent: " : "Duplicate: "}{t.title}</span>
                <StatusBadge status={t.status} />
              </button>
            ))}
          </Section>
        </>
      )}
    </aside>
  );
}
