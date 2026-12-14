import { CATEGORY_HINTS, CreateTicketSchema, PHOTO_TYPES, type CategoryHint } from "@civic/shared";
import { LocateFixed, Loader2, Search, Send } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import { createTicket, getTicket, uploadPhoto } from "../api";
import { label, SeverityBadge, Sla, StatusBadge } from "../components/Badges";
import { PinPicker, type LatLng } from "../components/Map";
import { usePoll } from "../usePoll";

const STORAGE_KEY = "civic:myTickets";

function savedIds(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function Tracker({ id, onOpen }: { id: string; onOpen: (id: string) => void }) {
  const load = useCallback(() => getTicket(id), [id]);
  const { data, error } = usePoll(load);
  if (!data) return <div className="card text-sm">{error ?? "Loading…"}</div>;
  const { ticket, parent, duplicates } = data;
  return (
    <div className="card space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold break-words">{ticket.title}</h3>
        <div className="flex gap-2"><SeverityBadge severity={ticket.severity} /><StatusBadge status={ticket.status} /></div>
      </div>
      <Sla ticket={ticket} />
      <p className="font-mono text-xs break-all text-slate-500">Tracking ID: {ticket.id}</p>
      {ticket.department && <p className="text-sm">Assigned to {label(ticket.department)}</p>}
      {parent && (
        <p className="text-sm">
          This looks like an issue already reported:{" "}
          <button className="text-teal-700 underline" onClick={() => onOpen(parent.id)}>{parent.title}</button> ({label(parent.status)})
        </p>
      )}
      {duplicates.length > 0 && <p className="text-sm text-slate-600">{duplicates.length} other report(s) linked to this one.</p>}
      {error && <p className="text-xs text-red-700">Live updates paused: {error}</p>}
    </div>
  );
}

export function CitizenPortal() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryHint, setCategory] = useState<CategoryHint>("OTHER");
  const [pin, setPin] = useState<LatLng | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ids, setIds] = useState(savedIds);
  const [active, setActive] = useState<string | null>(() => savedIds()[0] ?? null);
  const [lookup, setLookup] = useState("");

  function locate() {
    navigator.geolocation.getCurrentPosition(
      (p) => setPin({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setError("Could not get your location. Click the map instead."),
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!pin) return setError("Drop a pin on the map to mark the location");
    const draft = { title, description, categoryHint, lat: pin.lat, lng: pin.lng };
    const check = CreateTicketSchema.safeParse(draft);
    if (!check.success) return setError(check.error.issues[0]!.message);
    setBusy(true);
    try {
      const photoKey = photo ? await uploadPhoto(photo) : null;
      const ticket = await createTicket({ ...draft, photoKey });
      const next = [ticket.id, ...ids].slice(0, 10);
      setIds(next);
      setActive(ticket.id);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage blocked: history is optional */ }
      setTitle(""); setDescription(""); setCategory("OTHER"); setPin(null); setPhoto(null);
      setFormKey((k) => k + 1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form key={formKey} onSubmit={(e) => void submit(e)} className="card space-y-4">
        <h2 className="text-lg font-semibold">Report a civic issue</h2>
        <label className="block text-sm font-medium">Title
          <input className="input mt-1" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Open manhole near the bus stop" required />
        </label>
        <label className="block text-sm font-medium">Description
          <textarea className="input mt-1" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} required />
        </label>
        <label className="block text-sm font-medium">Category
          <select className="input mt-1" value={categoryHint} onChange={(e) => setCategory(e.target.value as CategoryHint)}>
            {CATEGORY_HINTS.map((c) => <option key={c} value={c}>{label(c)}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium">Photo (optional)
          <input type="file" accept={PHOTO_TYPES.join(",")} className="mt-1 block w-full text-sm" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
        </label>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Location {pin && <span className="font-normal text-slate-500">({pin.lat.toFixed(5)}, {pin.lng.toFixed(5)})</span>}</span>
            <button type="button" onClick={locate} className="flex items-center gap-1 text-sm text-teal-700"><LocateFixed className="size-4" /> Use my location</button>
          </div>
          <PinPicker value={pin} onChange={setPin} />
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button className="btn w-full" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Submit report
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Track a report</h2>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (lookup.trim()) setActive(lookup.trim()); }}>
          <input className="input" value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder="Paste a tracking ID" aria-label="Tracking ID" />
          <button className="btn"><Search className="size-4" /> Track</button>
        </form>
        {active ? <Tracker id={active} onOpen={setActive} /> : <p className="text-sm text-slate-500">Your submitted reports will appear here.</p>}
        {ids.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {ids.map((id) => (
              <button key={id} onClick={() => setActive(id)}
                className={`rounded border px-2 py-1 font-mono text-xs ${id === active ? "border-teal-700 bg-teal-50" : "border-slate-200 bg-white"}`}>
                {id.slice(0, 8)}
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
