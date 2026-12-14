import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import {
  CreateTicketSchema, ListTicketsQuerySchema, PresignRequestSchema, STATUS_TRANSITIONS,
  TicketIdSchema, UpdateStatusSchema, type TicketDetail, type TicketListResponse,
} from "@civic/shared";
import { z, ZodError } from "zod";
import { enqueueTriage, photoExists, presignDownload, presignUpload } from "./aws.js";
import { config } from "./config.js";
import { getSops, getTicket, insertTicket, listDuplicates, listTickets, pool, setStatus } from "./db.js";

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const app = express();
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: "32kb" }));

app.get("/api/health", async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ ok: true });
});

app.post("/api/uploads/presign", async (req, res) => {
  res.json(await presignUpload(PresignRequestSchema.parse(req.body)));
});

app.post("/api/tickets", async (req, res) => {
  const input = CreateTicketSchema.parse(req.body);
  if (input.photoKey && !(await photoExists(input.photoKey))) {
    throw new HttpError(400, "Photo was not uploaded or is too large");
  }
  const ticket = await insertTicket(input);
  // The ticket is already saved. If SQS is down, the worker's sweeper picks it up later.
  await enqueueTriage({ ticketId: ticket.id }).catch((err) =>
    console.error(`Could not enqueue ${ticket.id}:`, err.message));
  res.status(201).json(ticket);
});

app.get("/api/tickets", async (req, res) => {
  const body: TicketListResponse = { tickets: await listTickets(ListTicketsQuerySchema.parse(req.query)) };
  res.json(body);
});

app.get("/api/tickets/:id", async (req, res) => {
  const found = await getTicket(TicketIdSchema.parse(req.params.id));
  if (!found) throw new HttpError(404, "Ticket not found");
  const { ticket, photoKey } = found;
  const [parent, duplicates, citedSops, photoUrl] = await Promise.all([
    ticket.duplicateOf ? getTicket(ticket.duplicateOf) : null,
    listDuplicates(ticket.id),
    getSops(ticket.citedSopIds),
    photoKey ? presignDownload(photoKey) : null,
  ]);
  const body: TicketDetail = { ticket, photoUrl, parent: parent?.ticket ?? null, duplicates, citedSops };
  res.json(body);
});

app.patch("/api/tickets/:id/status", async (req, res) => {
  const id = TicketIdSchema.parse(req.params.id);
  const { status } = UpdateStatusSchema.parse(req.body);
  const found = await getTicket(id);
  if (!found) throw new HttpError(404, "Ticket not found");
  const current = found.ticket.status;
  if (!STATUS_TRANSITIONS[current].includes(status)) {
    throw new HttpError(409, `Cannot move from ${current} to ${status}`);
  }
  const updated = await setStatus(id, current, status);
  if (!updated) throw new HttpError(409, "Ticket changed in the meantime; reload and retry");
  res.json(updated);
});

app.use("/api", (_req, res) => { res.status(404).json({ error: "Not found" }); });

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: "Validation failed", details: z.flattenError(err) });
    return;
  }
  const status = err instanceof HttpError ? err.status : Number(err?.status) || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? "Internal server error" : err.message });
};
app.use(onError);
