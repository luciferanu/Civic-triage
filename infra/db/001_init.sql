-- Idempotent schema. Applied on first container start and by `npm run db:migrate`.
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS sops (
  id             text PRIMARY KEY,
  title          text NOT NULL,
  department     text NOT NULL,
  base_severity  text NOT NULL CHECK (base_severity IN ('CRITICAL','HIGH','MEDIUM','LOW')),
  sla_hours      integer NOT NULL CHECK (sla_hours > 0),
  content        text NOT NULL
);

CREATE TABLE IF NOT EXISTS sop_chunks (
  id              bigserial PRIMARY KEY,
  sop_id          text NOT NULL REFERENCES sops(id) ON DELETE CASCADE,
  chunk_index     integer NOT NULL,
  content         text NOT NULL,
  embedding       vector(1024) NOT NULL,
  embedding_model text NOT NULL,
  UNIQUE (sop_id, chunk_index, embedding_model)
);

CREATE TABLE IF NOT EXISTS tickets (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title                text NOT NULL,
  description          text NOT NULL,
  category_hint        text NOT NULL,
  photo_key            text,
  location             geography(Point, 4326) NOT NULL,
  status               text NOT NULL DEFAULT 'PENDING_TRIAGE'
                         CHECK (status IN ('PENDING_TRIAGE','TRIAGED','IN_PROGRESS','RESOLVED')),
  severity             text CHECK (severity IN ('CRITICAL','HIGH','MEDIUM','LOW')),
  department           text,
  sla_hours            integer,
  sla_deadline         timestamptz,
  recommended_action   text,
  cited_sop_ids        text[] NOT NULL DEFAULT '{}',
  reasoning            text,
  vision_summary       text,
  triage_mode          text,
  triage_error         text,
  duplicate_of         uuid REFERENCES tickets(id) ON DELETE SET NULL,
  duplicate_similarity real,
  duplicate_distance_m real,
  embedding            vector(1024),
  embedding_model      text,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  triaged_at           timestamptz,
  resolved_at          timestamptz
);

CREATE INDEX IF NOT EXISTS tickets_location_idx  ON tickets USING gist (location);
CREATE INDEX IF NOT EXISTS tickets_status_idx    ON tickets (status, severity);
CREATE INDEX IF NOT EXISTS tickets_duplicate_idx ON tickets (duplicate_of);
-- No ANN index on embeddings: duplicate search is pre-filtered by the spatial index
-- and the SOP corpus is tiny, so exact search is both faster and fully accurate.
