import { SLA_CEILING_HOURS, type CategoryHint } from "@civic/shared";
import { mockProvider } from "./ai/mock.js";
import type { AiProvider, Photo, Report, RetrievedSop } from "./ai/types.js";
import { config } from "./config.js";
import { pool, toVector } from "./db.js";

export type PhotoLoader = (key: string) => Promise<Photo>;

/** Top SOPs by their best-matching chunk. */
async function retrieveSops(embedding: number[], model: string): Promise<RetrievedSop[]> {
  const { rows } = await pool.query(
    `WITH ranked AS (
       SELECT DISTINCT ON (c.sop_id) c.sop_id, c.content, 1 - (c.embedding <=> $1::vector) AS similarity
       FROM sop_chunks c
       WHERE c.embedding_model = $2
       ORDER BY c.sop_id, c.embedding <=> $1::vector
     )
     SELECT s.id AS "sopId", s.title, s.department, s.base_severity AS "baseSeverity",
            s.sla_hours AS "slaHours", s.content, r.similarity
     FROM ranked r JOIN sops s ON s.id = r.sop_id
     ORDER BY r.similarity DESC, s.id
     LIMIT 10`,
    [toVector(embedding), model],
  );
  return rows as RetrievedSop[];
}

/**
 * Triage one ticket. Returns false if there was nothing to do (already triaged or deleted),
 * which makes redelivered SQS messages harmless.
 * With useFallback the deterministic rules are used instead of the configured model.
 */
export async function triageTicket(
  ticketId: string, provider: AiProvider, loadPhoto: PhotoLoader, useFallback = false,
): Promise<boolean> {
  const { rows } = await pool.query(
    `SELECT title, description, category_hint, photo_key FROM tickets
     WHERE id = $1 AND status = 'PENDING_TRIAGE'`,
    [ticketId],
  );
  const row = rows[0];
  if (!row) return false;

  const engine = useFallback ? mockProvider : provider;
  const report: Report = {
    title: row.title, description: row.description, categoryHint: row.category_hint as CategoryHint,
  };
  const text = `${report.title}. ${report.description}`;

  const vision = row.photo_key && !useFallback
    ? await engine.assessPhoto(report, await loadPhoto(row.photo_key))
    : null;

  const [ticketVector, queryVector] = await Promise.all([
    engine.embed(text, "ticket"),
    engine.embed(text, "query"),
  ]);

  const retrieved = await retrieveSops(queryVector, engine.embeddingModel);
  if (retrieved.length === 0) {
    if (!useFallback) throw new Error(`No SOP chunks for ${engine.embeddingModel}. Run "npm run seed".`);
  }
  // The mock ranks with a category boost, so it sees all candidates; real models get the top 4.
  const sops = engine === mockProvider ? retrieved : retrieved.slice(0, 4);

  const { decision, reasoning } = await engine.triage(report, sops, vision);
  const allowed = new Set(sops.map((s) => s.sopId));
  const citedSopIds = [...new Set(decision.cited_sop_ids)].filter((id) => allowed.has(id));
  const slaHours = Math.min(decision.sla_hours, SLA_CEILING_HOURS[decision.severity]);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Serialises matching across worker instances so two simultaneous reports cannot both miss each other.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('civic-dedup'))");

    const dup = await client.query(
      `SELECT COALESCE(t.duplicate_of, t.id) AS parent_id,
              1 - (t.embedding <=> $2::vector) AS similarity,
              ST_Distance(t.location, me.location) AS distance_m
       FROM tickets me
       JOIN tickets t ON t.id <> me.id AND ST_DWithin(t.location, me.location, $3)
       WHERE me.id = $1
         AND t.embedding_model = $4
         AND t.status <> 'RESOLVED'
         AND 1 - (t.embedding <=> $2::vector) >= $5
       ORDER BY similarity DESC, t.created_at
       LIMIT 1`,
      [ticketId, toVector(ticketVector), config.duplicateRadiusM, engine.embeddingModel, config.duplicateSimilarity],
    );
    const match = dup.rows[0];

    const updated = await client.query(
      `UPDATE tickets SET
         status = 'TRIAGED', severity = $2, department = $3, sla_hours = $4,
         sla_deadline = created_at + make_interval(hours => $4::int),
         recommended_action = $5, cited_sop_ids = $6, reasoning = $7, vision_summary = $8,
         triage_mode = $9, duplicate_of = $10, duplicate_similarity = $11, duplicate_distance_m = $12,
         embedding = $13::vector, embedding_model = $14, triage_error = $15,
         triaged_at = now(), updated_at = now()
       WHERE id = $1 AND status = 'PENDING_TRIAGE'`,
      [
        ticketId, decision.severity, decision.department, slaHours, decision.recommended_action,
        citedSopIds, reasoning, vision?.summary ?? null,
        useFallback ? "rule-fallback" : engine.label,
        match?.parent_id ?? null, match?.similarity ?? null, match?.distance_m ?? null,
        toVector(ticketVector), engine.embeddingModel,
        useFallback ? "AI provider failed; triaged by rules. Please review." : null,
      ],
    );
    await client.query("COMMIT");
    return updated.rowCount === 1;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
