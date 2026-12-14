import {
  MAX_PHOTO_BYTES, PresignRequestSchema, type ApiError, type CreateTicketRequest, type ListTicketsQuery,
  type PresignResponse, type Ticket, type TicketDetail, type TicketListResponse, type TicketStatus,
} from "@civic/shared";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, { headers: { "content-type": "application/json" }, ...init });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiError | null;
    const details = body?.details as { fieldErrors?: Record<string, string[]> } | undefined;
    const fields = Object.entries(details?.fieldErrors ?? {}).map(([k, v]) => `${k}: ${v.join(", ")}`);
    throw new Error(fields.length ? fields.join("; ") : body?.error ?? `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export async function uploadPhoto(file: File): Promise<string> {
  const parsed = PresignRequestSchema.safeParse({ contentType: file.type, sizeBytes: file.size });
  if (!parsed.success) {
    throw new Error(`Photo must be JPEG, PNG or WebP, up to ${(MAX_PHOTO_BYTES / 1e6).toFixed(2)} MB`);
  }
  const { uploadUrl, photoKey } = await request<PresignResponse>("/uploads/presign", {
    method: "POST", body: JSON.stringify(parsed.data),
  });
  const res = await fetch(uploadUrl, { method: "PUT", headers: { "content-type": file.type }, body: file });
  if (!res.ok) throw new Error("Photo upload failed");
  return photoKey;
}

export const createTicket = (body: CreateTicketRequest) =>
  request<Ticket>("/tickets", { method: "POST", body: JSON.stringify(body) });

export const getTicket = (id: string) => request<TicketDetail>(`/tickets/${encodeURIComponent(id)}`);

export function listTickets(query: ListTicketsQuery) {
  const params = new URLSearchParams(Object.entries(query).filter(([, v]) => v) as [string, string][]);
  return request<TicketListResponse>(`/tickets?${params}`);
}

export const updateStatus = (id: string, status: TicketStatus) =>
  request<Ticket>(`/tickets/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
