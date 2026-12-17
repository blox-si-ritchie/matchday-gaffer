SHELL := /bin/bash
ENV := set -a; source "$(CURDIR)/.env"; set +a
PY := "$(CURDIR)/.venv/bin/python"
SVC := services/gaffer
API_PORT ?= 8001
WEB_PORT ?= 5174

.PHONY: help venv setup check test agent api web

help: ## List the targets
	@grep -E '^[a-z]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-7s %s\n", $$1, $$2}'

venv: ## Make .venv with Python 3.12 and install the service requirements
	python3.12 -m venv .venv && .venv/bin/pip install -q -r $(SVC)/requirements.txt

setup: ## Wipe and rebuild the gaffer database on ClickHouse Cloud
	$(ENV); cd $(SVC) && $(PY) data.py setup

check: ## Time every query the screens use
	$(ENV); cd $(SVC) && $(PY) data.py check

test: ## Run the demo journey end to end (prints ok)
	$(ENV); cd $(SVC) && $(PY) test_agent.py

agent: ## Run the Gaffer agent locally on :8080
	$(ENV); cd $(SVC) && $(PY) agent.py

api: ## Run the FastAPI backend for the app on :8001 (API_PORT)
	$(ENV); cd $(SVC) && "$(CURDIR)/.venv/bin/uvicorn" api:app --port $(API_PORT)

web: ## Run the phone app on :5174 (WEB_PORT), proxying /api to the API
	cd apps/web && npm i && API_URL=http://localhost:$(API_PORT) npm run dev -- --port $(WEB_PORT) --strictPort
