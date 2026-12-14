import { Building2, ClipboardList, Megaphone } from "lucide-react";
import { useEffect, useState } from "react";
import { CitizenPortal } from "./pages/CitizenPortal";
import { OfficerDashboard } from "./pages/OfficerDashboard";

const TABS = [
  { hash: "#/citizen", label: "Report an issue", icon: Megaphone },
  { hash: "#/officer", label: "Officer triage", icon: ClipboardList },
];

export function App() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  const officer = hash.startsWith("#/officer");

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <h1 className="flex items-center gap-2 font-semibold"><Building2 className="size-5 text-teal-700" /> Civic Grievance Portal</h1>
          <nav className="flex gap-1">
            {TABS.map(({ hash: to, label, icon: Icon }) => {
              const active = officer === (to === "#/officer");
              return (
                <a key={to} href={to} aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm ${active ? "bg-teal-700 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
                  <Icon className="size-4" /> {label}
                </a>
              );
            })}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{officer ? <OfficerDashboard /> : <CitizenPortal />}</main>
    </div>
  );
}
