.PHONY: dev build test lint format typecheck migrate seed clean help

## ─────────────────────────────────────────────────────────────────────────────
## Constellia — Task Runner
## ─────────────────────────────────────────────────────────────────────────────

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2}'

dev: ## Start all services in development mode (Docker Compose)
	docker compose -f docker-compose.dev.yml up

dev-bg: ## Start all services in background
	docker compose -f docker-compose.dev.yml up -d

stop: ## Stop all development services
	docker compose -f docker-compose.dev.yml down

build: ## Build all apps and packages
	pnpm turbo run build

test: ## Run all tests
	pnpm turbo run test

lint: ## Lint all packages
	pnpm turbo run lint

format: ## Format all files with Prettier
	pnpm prettier --write "**/*.{ts,tsx,js,jsx,json,md,css}"

format-check: ## Check formatting without writing
	pnpm prettier --check "**/*.{ts,tsx,js,jsx,json,md,css}"

typecheck: ## Type-check all packages
	pnpm turbo run typecheck

migrate: ## Run database migrations
	pnpm --filter @constellia/server prisma:migrate

migrate-dev: ## Create a new migration in development
	pnpm --filter @constellia/server exec prisma migrate dev

seed: ## Seed the database with development data
	pnpm --filter @constellia/server prisma:seed

install: ## Install all dependencies
	pnpm install

clean: ## Remove all build artifacts and caches
	pnpm turbo run clean || true
	find . -type d -name "dist" -not -path "*/node_modules/*" | xargs rm -rf
	find . -type d -name ".turbo" | xargs rm -rf
	find . -type d -name "coverage" -not -path "*/node_modules/*" | xargs rm -rf

logs: ## Tail logs from all development containers
	docker compose -f docker-compose.dev.yml logs -f

db-shell: ## Open a PostgreSQL shell
	docker compose -f docker-compose.dev.yml exec postgres psql -U constellia constellia

redis-cli: ## Open a Redis CLI
	docker compose -f docker-compose.dev.yml exec redis redis-cli
