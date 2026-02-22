# Media Catalog API

REST API microservice for managing a media catalog of artists and their works. Built with Node.js, TypeScript, Express, and PostgreSQL.

## Tech Stack

- **Runtime:** Node.js 22 LTS, TypeScript 5
- **Framework:** Express 5
- **Database:** PostgreSQL 16 (Docker)
- **ORM:** Prisma 7 with `@prisma/adapter-pg`
- **Validation:** Zod 4
- **Security:** Helmet, CORS, rate limiting
- **Logging:** Pino (structured JSON with request correlation IDs)
- **Testing:** Jest + Supertest
- **Containerization:** Docker multi-stage build

## Quick Start

```bash
# Prerequisites: Node.js 22+, Docker

cp .env.example .env    # configure if needed
make setup              # install deps, start DB, migrate, seed
make dev                # start server on http://localhost:3000
```

Or run fully containerized:

```bash
docker compose --profile full up --build
```

## Available Commands

```
make help               Show all commands
make setup              Full first-time setup (install, DB, migrate, seed)
make dev                Start dev server with hot reload
make test               Run all tests
make test-coverage      Run tests with coverage report
make db-up              Start PostgreSQL container
make db-down            Stop PostgreSQL container
make db-reset           Destroy and recreate database from scratch
make db-psql            Open interactive psql shell
make db-studio          Open Prisma Studio GUI (http://localhost:5555)
make seed               Re-ingest CSV data (idempotent)
make migrate            Run Prisma migrations
make build              Compile TypeScript
make start              Build and run production server
make clean              Remove build artifacts and node_modules
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | Frontend UI (SPA) |
| `GET` | `/health` | Health check with DB connectivity status |
| `GET` | `/api/artists` | List all artists (optional `?type=` filter) |
| `GET` | `/api/artists/:id` | Get artist details with all media |
| `GET` | `/api/artists/:id/media` | Get all media for a specific artist |
| `GET` | `/api/media/:id` | Get a single media item with artist info |
| `POST` | `/api/upload` | Import CSV data (JSON body: `{ content: "..." }`) |

### Example Requests

```bash
# List all artists
curl http://localhost:3000/api/artists

# Filter artists by type
curl http://localhost:3000/api/artists?type=Author

# Get an artist's media
curl http://localhost:3000/api/artists/<uuid>/media

# Get a single media item
curl http://localhost:3000/api/media/<uuid>

# Import CSV data
curl -X POST http://localhost:3000/api/upload \
  -H "Content-Type: application/json" \
  -d '{"content":"full_name,artist_type,media_name,media_type\nTest,Author,Book,Book"}'
```

### Response Format

All list endpoints return:
```json
{
  "data": [...],
  "count": 8
}
```

Single-resource endpoints return:
```json
{
  "data": { ... }
}
```

Upload endpoint returns:
```json
{
  "data": {
    "artists": { "created": 8, "skipped": 24 },
    "media": { "created": 30, "skipped": 2 },
    "issues": [...]
  },
  "message": "Imported 8 artists and 30 media items"
}
```

Error responses:
```json
{
  "error": "NotFoundError",
  "message": "Artist with id '...' not found"
}
```

## Security

The API includes production-grade security middleware:

- **Helmet** — sets security headers (X-Content-Type-Options, X-Frame-Options, etc.)
- **CORS** — cross-origin resource sharing with sensible defaults
- **Rate limiting** — 100 requests per 15 minutes per IP on `/api` routes
- **Body size limits** — 1MB max for JSON and URL-encoded payloads
- **Request tracing** — every response includes `x-request-id` for correlation

## Database Schema

Two normalized tables with a one-to-many relationship:

```
artists                              media
├── id          UUID (PK)            ├── id          UUID (PK)
├── full_name   TEXT                 ├── media_name  TEXT
├── artist_type TEXT                 ├── media_type  TEXT
├── created_at  TIMESTAMP            ├── artist_id   UUID (FK → artists.id)
└── updated_at  TIMESTAMP            ├── created_at  TIMESTAMP
                                     └── updated_at  TIMESTAMP
UNIQUE(full_name, artist_type)
                                     UNIQUE(media_name, artist_id)
                                     ON DELETE CASCADE
```

### Design Decisions

- **Normalized schema** — artist data stored once, referenced by FK. Eliminates update anomalies from the flat CSV format.
- **UUID primary keys** — no sequential ID leakage, no coordination needed for distributed inserts.
- **Composite unique constraints** — `(full_name, artist_type)` on artists allows the same name across different types; `(media_name, artist_id)` on media prevents duplicates per artist while allowing different artists to share a title.
- **Cascade delete** — removing an artist removes all their media. A media item without an artist has no meaning in this domain.

## CSV Data Ingestion

Both the seed script (`make seed`) and the upload API (`POST /api/upload`) share the same 4-pass import pipeline:

| Pass | Action |
|------|--------|
| 1. Normalize | Trim whitespace, log what was cleaned |
| 2. Dedup | Detect exact and case-inconsistent duplicates |
| 3. Upsert artists | Create or match artists by `(name, type)` |
| 4. Upsert media | Create or match media by `(name, artist_id)` |

Data quality issues detected:

| Issue | Example | Resolution |
|-------|---------|------------|
| Trailing whitespace | `"Stephen King "` | Trimmed |
| Leading whitespace | `" 2112"` | Trimmed |
| Case-inconsistent duplicate | `"The Wall"` vs `"The wall"` | First occurrence wins |
| Exact duplicate | `"Physical Graffiti"` x2 | Skipped via upsert |

All issues are logged as structured warnings. The import is **idempotent** — safe to re-run without creating duplicates.

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `NODE_ENV` | `development` | `development`, `test`, or `production` |
| `PORT` | `3000` | Server port (1–65535) |
| `LOG_LEVEL` | `info` | `trace`, `debug`, `info`, `warn`, `error`, `fatal` |
| `DATABASE_URL` | — | PostgreSQL connection string (required) |
| `DB_USER` | `media_user` | Docker Compose Postgres user |
| `DB_PASSWORD` | `media_pass` | Docker Compose Postgres password |
| `DB_NAME` | `media_catalog` | Docker Compose Postgres database |
| `DB_PORT` | `5432` | Docker Compose Postgres port |
| `CSV_PATH` | `./reference/media.csv` | Path to seed CSV file |

## Docker Deployment

### Development (DB only)

```bash
docker compose up -d          # start PostgreSQL
make migrate                  # run migrations
make seed                     # seed data
make dev                      # start Node.js dev server
```

### Full stack (app + DB)

```bash
docker compose --profile full up --build
```

The `full` profile builds the API from the multi-stage `Dockerfile` and starts it alongside PostgreSQL. The app waits for the database health check before starting.

## Project Structure

```
src/
  server.ts               Entry point with graceful shutdown + startup DB check
  app.ts                  Express app factory with security middleware
  config/
    index.ts              Zod-validated environment config
    database.ts           Prisma client singleton with pg adapter
  routes/
    index.ts              Route mounting (/api prefix)
    artists.routes.ts     Artist endpoints
    media.routes.ts       Media endpoints
    upload.routes.ts      CSV upload endpoint
  controllers/
    artists.controller.ts HTTP layer — params, validation, response
    media.controller.ts
    upload.controller.ts  CSV upload with Zod validation
  services/
    artists.service.ts    Business logic and database queries
    media.service.ts
    csv.service.ts        4-pass CSV import pipeline (shared by seed + API)
  middleware/
    errorHandler.ts       Centralized error handling (Zod, CSV, Prisma, AppError)
    requestId.ts          x-request-id correlation ID generation
    requestLogger.ts      Structured request/response logging with log levels
  utils/
    logger.ts             Pino logger singleton
    errors.ts             AppError class hierarchy
  seed/
    index.ts              CLI seed script (delegates to csv.service)
public/
  index.html              Frontend SPA (vanilla HTML/CSS/JS)
prisma/
  schema.prisma           Data model definition
  migrations/             Auto-generated SQL migrations
tests/
  setup.ts                Test data seeding and teardown
  integration/
    artists.test.ts       Artist endpoint tests
    media.test.ts         Media, health, and 404 tests
    upload.test.ts        CSV upload tests (validation, data quality, idempotency)
    errorHandler.test.ts  Security headers, CORS, error format tests
Dockerfile                Multi-stage production build
docker-compose.yml        PostgreSQL + optional app container
Makefile                  Development commands
```

## Architecture

```
Request → helmet → cors → json parser → requestId → requestLogger
       → rateLimit (API only) → Router → Controller → Service → Prisma → PostgreSQL
                                              ↓ (on error)
                                      errorHandler middleware
```

- **Controllers** handle HTTP concerns only: extract params, validate with Zod, call services, send responses.
- **Services** contain business logic and database queries. No HTTP awareness.
- **Middleware** handles cross-cutting concerns: security, tracing, logging, error translation.
- **`createApp()` factory** — the Express app is created via a function (not a module-level singleton), enabling Supertest to instantiate fresh instances for testing.
