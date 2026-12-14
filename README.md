# Municipal & Civic Grievance Triage Portal

Citizens report issues with a photo and map pin. A queue worker rates severity, links nearby duplicates
(PostGIS + pgvector) and routes each ticket using municipal SOPs. Officers work the queue on a map.

```
client (React) --> server (Express) --> PostgreSQL (PostGIS + pgvector)
     |                  |                        ^
     | presigned PUT    | SQS message            |
     v                  v                        |
     S3  <----------- worker: vision -> embed -> SOP retrieval -> triage -> dedup
```

| Folder | Contents |
|---|---|
| `shared/` | Enums, TypeScript types and Zod schemas used by every workspace |
| `client/` | React, Vite, Tailwind, Leaflet |
| `server/` | REST API |
| `worker/` | SQS consumer, AI providers, `seed-sops.ts`, migration and smoke test |
| `infra/` | SQL schema, Postgres Dockerfile, LocalStack init script |

## Quick start (Windows PowerShell)

Needs [Node.js 22.12+](https://nodejs.org), Git and Docker Desktop (running).

```powershell
npm install
Copy-Item .env.example .env
npm run infra:up      # first run builds the Postgres image; waits until healthy
npm run db:migrate
npm run seed
npm run dev           # API, worker and UI together
```

Open http://localhost:5173 (citizen) and http://localhost:5173/#/officer (officer).

With the stack running, check the whole pipeline from a second PowerShell window:

```powershell
npm run smoke
```

If PowerShell reports that `npm.ps1` cannot be loaded, run
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, or type `npm.cmd` instead of `npm`.

Stop with `Ctrl+C`, then `npm run infra:down`. `npm run infra:reset` also deletes the database.
LocalStack keeps S3 and SQS in memory, so photos are lost when its container is recreated.

## AI modes

| `AI_PROVIDER` | Needs | Notes |
|---|---|---|
| `auto` (default) | nothing | Gemini if `GEMINI_API_KEY` is set, else mock |
| `mock` | nothing | Deterministic. Matches words, not meaning, and **does not look at photos** |
| `gemini` | `GEMINI_API_KEY` | Vision, embeddings and triage |
| `bedrock` | AWS credentials with Bedrock model access | For example `$env:AWS_PROFILE = "your-profile"` |

**After changing provider or embedding model, run `npm run seed` again and restart.** Vectors are tagged with
their model and never compared across models, so older tickets will not be matched against new ones.

Duplicate similarity thresholds for Gemini and Bedrock are starting values, not tuned ones. Adjust
`DUPLICATE_SIMILARITY` against real reports.

If the model keeps failing for a ticket, the third attempt uses the rule-based fallback and the ticket is
flagged for officer review.

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/uploads/presign` | `{contentType, sizeBytes}` returns a presigned S3 PUT URL |
| POST | `/api/tickets` | Create a ticket |
| GET | `/api/tickets?status=&severity=` | Queue (up to 500) |
| GET | `/api/tickets/:id` | Ticket, photo URL, duplicates, cited SOPs |
| PATCH | `/api/tickets/:id/status` | `TRIAGED` to `IN_PROGRESS` to `RESOLVED` |

## Checks

```powershell
npm run typecheck
npm test
npm run build
```

## Before any real deployment

- **There is no authentication.** Anyone who can reach the API can list every report and change statuses.
  It binds to `127.0.0.1` by default. Add officer sign-in and role checks before exposing it.
- Add rate limiting, photo malware/content checks, and cleanup of uploads that never became tickets.
- Reports and photos can contain personal data and are sent to the AI provider when one is configured.
- Replace the sample SOPs in `worker/src/scripts/sops.ts` with approved procedures.
- OpenStreetMap's public tile server is for light use; choose a tile provider for production.
- LocalStack is pinned to 4.14.0 because newer releases require an auth token.
- For real AWS, clear `LOCAL_AWS_ENDPOINT`, create the bucket (with CORS), queue and dead-letter queue
  (see `infra/localstack/init.sh`), and use RDS PostgreSQL with `postgis` and `vector`.

## Push to GitHub

```powershell
git init -b main
git add .
git update-index --chmod=+x infra/localstack/init.sh
git commit -m "Civic grievance triage portal"
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```
