import pg from "pg";
import type { CreateTicketSchema, ListTicketsQuery, SopRule, Ticket, TicketStatus } from "@civic/shared";
import type { z } from "zod";
import { config } from "./config.js";

export const pool = new pg.Pool({ connectionString: config.databaseUrl });
pool.on("error", (err) => console.error("Idle Postgres client error:", err.message));

const COLUMNS = `
  id, title, description, category_hint, status, severity, department, sla_hours, sla_deadline,
  recommended_action, cited_sop_ids, reasoning, vision_summary, triage_mode, triage_error,
  duplicate_of, duplicate_similarity, duplicate_distance_m, created_at, updated_at, photo_key,
  ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng`;

type Row = Record<string, any>;
const iso = (d: Date | null) => (d ? d.toISOString() : null);

function toTicket(r: Row): Ticket {
  return {
    id: r.id, title: r.title, description: r.description, categoryHint: r.category_hint,
    lat: r.lat, lng: r.lng, status: r.status, severity: r.severity, department: r.department,
    slaHours: r.sla_hours, slaDeadline: iso(r.sla_deadline), recommendedAction: r.recommended_action,
    citedSopIds: r.cited_sop_ids, reasoning: r.reasoning, visionSummary: r.vision_summary,
    triageMode: r.triage_mode, triageError: r.triage_error, duplicateOf: r.duplicate_of,
    duplicateSimilarity: r.duplicate_similarity, duplicateDistanceM: r.duplicate_distance_m,
    createdAt: iso(r.created_at)!, updatedAt: iso(r.updated_at)!,
  };
}

export async function insertTicket(input: z.output<typeof CreateTicketSchema>): Promise<Ticket> {
  const { rows } = await pool.query(
    `INSERT INTO tickets (title, description, category_hint, photo_key, location)
     VALUES ($1, $2, $3, $4, ST_SetSRID(ST_MakePoint($5, $6), 4326)::geography)
     RETURNING ${COLUMNS}`,
    [input.title, input.description, input.categoryHint, input.photoKey, input.lng, input.lat],
  );
  return toTicket(rows[0]);
}

export async function listTickets({ status, severity }: ListTicketsQuery): Promise<Ticket[]> {
  const { rows } = await pool.query(
    `SELECT ${COLUMNS} FROM tickets
     WHERE ($1::text IS NULL OR status = $1) AND ($2::text IS NULL OR severity = $2)
     ORDER BY array_position(ARRAY['CRITICAL','HIGH','MEDIUM','LOW'], severity) NULLS FIRST,
              sla_deadline NULLS FIRST, created_at DESC
     LIMIT 500`,
    [status ?? null, severity ?? null],
  );
  return rows.map(toTicket);
}

export async function getTicket(id: string): Promise<{ ticket: Ticket; photoKey: string | null } | null> {
  const { rows } = await pool.query(`SELECT ${COLUMNS} FROM tickets WHERE id = $1`, [id]);
  return rows[0] ? { ticket: toTicket(rows[0]), photoKey: rows[0].photo_key } : null;
}

export async function listDuplicates(parentId: string): Promise<Ticket[]> {
  const { rows } = await pool.query(
    `SELECT ${COLUMNS} FROM tickets WHERE duplicate_of = $1 ORDER BY created_at`, [parentId],
  );
  return rows.map(toTicket);
}

export async function getSops(ids: string[]): Promise<SopRule[]> {
  if (ids.length === 0) return [];
  const { rows } = await pool.query(
    `SELECT id, title, department, base_severity AS "baseSeverity", sla_hours AS "slaHours", content
     FROM sops WHERE id = ANY($1) ORDER BY id`, [ids],
  );
  return rows as SopRule[];
}

/** Compare-and-set so two officers cannot apply conflicting transitions. */
export async function setStatus(id: string, from: TicketStatus, to: TicketStatus): Promise<Ticket | null> {
  const { rows } = await pool.query(
    `UPDATE tickets SET status = $3, updated_at = now(),
       resolved_at = CASE WHEN $3 = 'RESOLVED' THEN now() ELSE resolved_at END
     WHERE id = $1 AND status = $2 RETURNING ${COLUMNS}`,
    [id, from, to],
  );
  return rows[0] ? toTicket(rows[0]) : null;
}
