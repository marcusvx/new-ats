# ─────────────────────────────────────────────────────────────────
# ATS Search PoC — Makefile
# ─────────────────────────────────────────────────────────────────

.PHONY: help install build-libs build test lint \
        infra-up infra-down infra-logs \
        db-migrate db-pub db-seed db-reset \
        dev dev-api dev-cdc \
        clean clean-dist clean-all

# Default target
.DEFAULT_GOAL := help

# ─────────────────────────────────────────────────────────────────
# Help
# ─────────────────────────────────────────────────────────────────

help: ## Show this help message
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}' \
		| sort

# ─────────────────────────────────────────────────────────────────
# Install & Build
# ─────────────────────────────────────────────────────────────────

install: ## Install all workspace dependencies
	npm install

build-libs: ## Build libs in dependency order (shared-types → db → embedding)
	npm run build --workspace=libs/shared-types
	npm run build --workspace=libs/db
	npm run build --workspace=libs/embedding

build: build-libs ## Build all packages in dependency order
	npm run build --workspace=apps/api
	npm run build --workspace=apps/cdc-producer

# ─────────────────────────────────────────────────────────────────
# Test & Lint
# ─────────────────────────────────────────────────────────────────

test: ## Run unit tests (all workspaces)
	npm run test --workspaces --if-present

test-api: ## Run unit tests for apps/api only
	cd apps/api && npx vitest run --reporter=verbose

lint: ## Run ESLint + Prettier check
	npm run lint

lint-fix: ## Auto-fix lint and formatting issues
	npm run lint:fix

# ─────────────────────────────────────────────────────────────────
# Local Infrastructure (Docker)
# ─────────────────────────────────────────────────────────────────

infra-up: ## Start all Docker services (Postgres, Kafka, OpenSearch)
	docker compose -f infra/docker-compose.yml up -d
	@echo "──────────────────────────────────────────"
	@echo "  Postgres:            localhost:5432"
	@echo "  Kafka:               localhost:9092"
	@echo "  Kafka UI:            http://localhost:8080"
	@echo "  OpenSearch:          http://localhost:9200"
	@echo "  OpenSearch Dashboards: http://localhost:5601"
	@echo "──────────────────────────────────────────"

infra-down: ## Stop and remove all Docker services
	docker compose -f infra/docker-compose.yml down

infra-logs: ## Follow logs for all Docker services
	docker compose -f infra/docker-compose.yml logs -f

infra-ps: ## Show status of Docker services
	docker compose -f infra/docker-compose.yml ps

# ─────────────────────────────────────────────────────────────────
# Database
# ─────────────────────────────────────────────────────────────────

db-migrate: ## Run Drizzle migrations (requires Postgres running)
	cd libs/db && npm run migrate

db-pub: ## Create Postgres publication for CDC (run after db-migrate)
	cd libs/db && npm run setup-pub

db-seed: ## Seed database with 1,000 candidates, 10 jobs, 500 applications
	cd libs/db && npm run seed

db-reset: infra-down ## Destroy DB volume and restart fresh
	docker compose -f infra/docker-compose.yml down -v
	$(MAKE) infra-up
	@echo "Waiting for Postgres to be ready..."
	@sleep 5
	$(MAKE) db-migrate
	$(MAKE) db-pub
	$(MAKE) db-seed

# ─────────────────────────────────────────────────────────────────
# OpenSearch Index Setup
# ─────────────────────────────────────────────────────────────────

os-create-indices: ## Create OpenSearch indices with mappings
	@echo "Creating candidates_v1..."
	@curl -s -X PUT http://localhost:9200/candidates_v1 \
		-H 'Content-Type: application/json' \
		-d @infra/scripts/opensearch-mappings/candidates_v1.json | jq .
	@echo "Creating applications_v1..."
	@curl -s -X PUT http://localhost:9200/applications_v1 \
		-H 'Content-Type: application/json' \
		-d @infra/scripts/opensearch-mappings/applications_v1.json | jq .

os-delete-indices: ## Delete OpenSearch indices (⚠ destroys all indexed data)
	@curl -s -X DELETE http://localhost:9200/candidates_v1 | jq .
	@curl -s -X DELETE http://localhost:9200/applications_v1 | jq .

os-count: ## Show document counts for both indices
	@echo "candidates_v1:  $$(curl -s http://localhost:9200/candidates_v1/_count | jq .count) docs"
	@echo "applications_v1: $$(curl -s http://localhost:9200/applications_v1/_count | jq .count) docs"

# ─────────────────────────────────────────────────────────────────
# Development Servers
# ─────────────────────────────────────────────────────────────────

dev-api: build-libs ## Build libs then start apps/api in watch mode
	npm run dev:api

dev-cdc: build-libs ## Build libs then start apps/cdc-producer in watch mode
	npm run dev:cdc

dev: build-libs ## Build libs then start api and cdc-producer in parallel
	npx concurrently -k \
		-p "[{name}]" \
		-n "api,cdc" \
		-c "cyan.bold,yellow.bold" \
		"npm run dev:api" \
		"npm run dev:cdc"

# ─────────────────────────────────────────────────────────────────
# Full Setup (first-time)
# ─────────────────────────────────────────────────────────────────

setup: ## Full first-time setup: install → infra → db → indices
	@echo "1/5  Installing dependencies..."
	$(MAKE) install
	@echo "2/5  Starting infrastructure..."
	$(MAKE) infra-up
	@echo "3/5  Waiting for Postgres to be ready..."
	@sleep 6
	@echo "4/5  Running migrations + publication..."
	$(MAKE) db-migrate
	$(MAKE) db-pub
	@echo "5/5  Creating OpenSearch indices..."
	$(MAKE) os-create-indices
	@echo ""
	@echo "✅  Setup complete. Run 'make db-seed' to load test data."
	@echo "    Then 'make dev' to start the application."

# ─────────────────────────────────────────────────────────────────
# Clean
# ─────────────────────────────────────────────────────────────────

clean-dist: ## Remove all compiled dist/ directories
	find . -name "dist" -not -path "*/node_modules/*" -exec rm -rf {} + 2>/dev/null || true

clean: clean-dist ## Remove dist directories
	@echo "Compiled output removed."

clean-all: infra-down clean-dist ## Remove dist, node_modules, and Docker volumes
	docker compose -f infra/docker-compose.yml down -v 2>/dev/null || true
	find . -name "node_modules" -not -path "*/node_modules/*/node_modules" -exec rm -rf {} + 2>/dev/null || true
	@echo "Full clean complete."
