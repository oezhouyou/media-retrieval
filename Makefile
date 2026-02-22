.PHONY: help install dev start build test test-watch test-coverage \
       db-up db-down db-reset db-psql db-studio \
       migrate seed setup clean

# Default target
help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'

# ── Setup ────────────────────────────────────────────────────────────

install: ## Install dependencies
	npm install

setup: install db-up ## Full first-time setup: install, start DB, migrate, seed
	@echo "Waiting for PostgreSQL to be ready..."
	@until docker exec media_catalog_db pg_isready -U media_user -d media_catalog > /dev/null 2>&1; do sleep 1; done
	npx prisma migrate dev --name init
	npx prisma generate
	npm run seed
	@echo "\n✓ Setup complete. Run 'make dev' to start the server."

# ── Development ──────────────────────────────────────────────────────

dev: ## Start dev server with hot reload
	npm run dev

start: build ## Build and start production server
	npm run start

build: ## Compile TypeScript
	npm run build

# ── Database ─────────────────────────────────────────────────────────

db-up: ## Start PostgreSQL container
	docker compose up -d
	@echo "Waiting for PostgreSQL to be ready..."
	@until docker exec media_catalog_db pg_isready -U media_user -d media_catalog > /dev/null 2>&1; do sleep 1; done
	@echo "PostgreSQL is ready."

db-down: ## Stop PostgreSQL container
	docker compose down

db-reset: ## Reset database (destroy volume, re-create, migrate, seed)
	docker compose down -v
	docker compose up -d
	@echo "Waiting for PostgreSQL to be ready..."
	@until docker exec media_catalog_db pg_isready -U media_user -d media_catalog > /dev/null 2>&1; do sleep 1; done
	npx prisma migrate dev
	npx prisma generate
	npm run seed

db-psql: ## Open psql shell inside the database container
	docker exec -it media_catalog_db psql -U media_user -d media_catalog

db-studio: ## Open Prisma Studio (GUI database browser)
	npx prisma studio

# ── Schema & Data ────────────────────────────────────────────────────

migrate: ## Run Prisma migrations
	npx prisma migrate dev

seed: ## Seed database from CSV
	npm run seed

# ── Testing ──────────────────────────────────────────────────────────

test: ## Run all tests
	npm test

test-watch: ## Run tests in watch mode
	npm run test:watch

test-coverage: ## Run tests with coverage report
	npm run test:coverage

# ── Cleanup ──────────────────────────────────────────────────────────

clean: ## Remove build artifacts and node_modules
	rm -rf dist node_modules coverage
