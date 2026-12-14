/** End-to-end check against a running stack: upload, create, triage, deduplicate, resolve. */
import assert from "node:assert/strict";
import type { PresignResponse, Ticket, TicketDetail } from "@civic/shared";
import { config } from "../config.js";

async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(`${config.apiUrl}/api${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

async function triaged(id: string): Promise<TicketDetail> {
  for (let i = 0; i < 90; i++) {
    const detail = await api<TicketDetail>(`/tickets/${id}`);
    if (detail.ticket.status !== "PENDING_TRIAGE") return detail;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Ticket ${id} was not triaged in time. Is the worker running?`);
}

// 1x1 PNG
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const { uploadUrl, photoKey } = await api<PresignResponse>("/uploads/presign", "POST", {
  contentType: "image/png", sizeBytes: png.length,
});
const put = await fetch(uploadUrl, { method: "PUT", headers: { "content-type": "image/png" }, body: png });
assert.equal(put.status, 200, "S3 upload failed");

// Random spot so reruns do not match tickets from earlier runs
const lat = 12.9 + Math.random() * 0.1;
const lng = 77.55 + Math.random() * 0.1;
const base = { categoryHint: "SEWAGE", lat, lng };

const first = await api<Ticket>("/tickets", "POST", {
  ...base, photoKey, title: "Open manhole on main road",
  description: "The manhole cover is missing near the bus stop and sewage is overflowing.",
});
const a = await triaged(first.id);
console.log("First :", a.ticket.severity, a.ticket.department, a.ticket.citedSopIds, a.ticket.triageMode);
assert.ok(a.photoUrl && (await fetch(a.photoUrl)).ok, "Photo download failed");
assert.ok(a.ticket.slaDeadline && a.citedSops.length > 0, "Missing SLA or SOP citation");

const second = await api<Ticket>("/tickets", "POST", {
  ...base, lat: lat + 0.0003, title: "Manhole open near bus stop",
  description: "Missing manhole cover, sewage overflowing on the main road.",
});
const b = await triaged(second.id);
assert.equal(b.ticket.duplicateOf, first.id, "Nearby similar report was not linked");

const far = await api<Ticket>("/tickets", "POST", {
  ...base, lat: lat + 0.01, title: "Manhole open near bus stop",
  description: "Missing manhole cover, sewage overflowing on the main road.",
});
const c = await triaged(far.id);
assert.notEqual(c.ticket.duplicateOf, first.id, "A report 1 km away must not be linked");

await api(`/tickets/${first.id}/status`, "PATCH", { status: "IN_PROGRESS" });
const resolved = await api<Ticket>(`/tickets/${first.id}/status`, "PATCH", { status: "RESOLVED" });
assert.equal(resolved.status, "RESOLVED");
console.log("Smoke test passed");
