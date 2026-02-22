# Media Catalog API

REST API microservice for managing a media catalog of artists and their works. Built with Node.js, TypeScript, Express, and PostgreSQL.

## Tech Stack

- **Runtime:** Node.js 22 LTS, TypeScript 5
- **Framework:** Express 5
- **Database:** PostgreSQL 16 (Docker)
- **ORM:** Prisma 7 with `@prisma/adapter-pg`
- **Validation:** Zod 4
- **Logging:** Pino (structured JSON)
- **Testing:** Jest + Supertest

## Quick Start

```bash
# Prerequisites: Node.js 22+, Docker

cp .env.example .env    # configure if needed
make setup              # install deps, start DB, migrate, seed
make dev                # start server on http://localhost:3000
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
| `GET` | `/health` | Health check with DB connectivity status |
| `GET` | `/api/artists` | List all artists (optional `?type=` filter) |
| `GET` | `/api/artists/:id` | Get artist details with all media |
| `GET` | `/api/artists/:id/media` | Get all media for a specific artist |
| `GET` | `/api/media/:id` | Get a single media item with artist info |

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

Error responses:
```json
{
  "error": "NotFoundError",
  "message": "Artist with id '...' not found"
}
```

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

The seed script (`make seed`) parses `reference/media.csv` and handles these data quality issues:

| Issue | Example | Resolution |
|-------|---------|------------|
| Trailing whitespace | `"Stephen King "` | Trimmed |
| Leading whitespace | `" 2112"` | Trimmed |
| Case-inconsistent duplicate | `"The Wall"` vs `"The wall"` | First occurrence wins |
| Exact duplicate | `"Physical Graffiti"` x2 | Skipped via upsert |

All issues are logged as structured warnings during ingestion. The seed script is **idempotent** — safe to re-run at any time without creating duplicates.

## Database Inspection

```bash
# Interactive psql shell
make db-psql

# Example queries:
SELECT * FROM artists ORDER BY full_name;

SELECT a.full_name, a.artist_type, m.media_name, m.media_type
FROM media m JOIN artists a ON m.artist_id = a.id
ORDER BY a.full_name, m.media_name;

SELECT a.full_name, COUNT(m.id) as media_count
FROM artists a LEFT JOIN media m ON m.artist_id = a.id
GROUP BY a.id, a.full_name ORDER BY media_count DESC;
```

Or use **Prisma Studio** for a GUI: `make db-studio`

## Project Structure

```
src/
  server.ts               Entry point with graceful shutdown
  app.ts                  Express app factory (createApp pattern)
  config/
    index.ts              Zod-validated environment config
    database.ts           Prisma client singleton with pg adapter
  routes/
    index.ts              Route mounting (/api prefix)
    artists.routes.ts     Artist endpoints
    media.routes.ts       Media endpoints
  controllers/
    artists.controller.ts HTTP layer — params, validation, response
    media.controller.ts
  services/
    artists.service.ts    Business logic and database queries
    media.service.ts
  middleware/
    errorHandler.ts       Centralized error handling (Zod, Prisma, AppError)
    requestLogger.ts      Structured request/response logging
  utils/
    logger.ts             Pino logger singleton
    errors.ts             AppError class hierarchy
  seed/
    index.ts              CSV parsing, normalization, dedup, upsert
prisma/
  schema.prisma           Data model definition
  migrations/             Auto-generated SQL migrations
tests/
  setup.ts                Test data seeding and teardown
  integration/
    artists.test.ts       Artist endpoint tests (9 tests)
    media.test.ts         Media, health, and 404 tests (5 tests)
```

## Architecture

```
Request → Express → requestLogger → Router → Controller → Service → Prisma → PostgreSQL
                                                  ↓ (on error)
                                          errorHandler middleware
```

- **Controllers** handle HTTP concerns only: extract params, validate with Zod, call services, send responses.
- **Services** contain business logic and database queries. No HTTP awareness.
- **Middleware** handles cross-cutting concerns: logging, error translation.
- **`createApp()` factory** — the Express app is created via a function (not a module-level singleton), enabling Supertest to instantiate fresh instances for testing.
