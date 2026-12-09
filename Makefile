# Off-Device LAN Web Console — developer tasks
# Run from the repository root. The Python toolchain lives in backend/.venv.

PYTHON ?= backend/.venv/Scripts/python.exe

.PHONY: help install migrate seed reset run health test clean-var

help:
	@echo "install    Create the venv and install backend dependencies"
	@echo "migrate    Apply Alembic migrations to the configured database"
	@echo "seed       Reset demo rows and insert the full demo dataset"
	@echo "reset      Delete demo rows, preserving RBAC roles"
	@echo "run        Start the API with uvicorn (reload enabled)"
	@echo "health     Query /api/v1/health"
	@echo "test       Run the backend test suite"

install:
	cd backend && python -m venv .venv && .venv/Scripts/python.exe -m pip install -U pip && .venv/Scripts/python.exe -m pip install -r requirements-dev.txt

migrate:
	cd backend && .venv/Scripts/python.exe -m alembic upgrade head

seed:
	cd backend && .venv/Scripts/python.exe scripts/seed_demo.py --seed

reset:
	cd backend && .venv/Scripts/python.exe scripts/seed_demo.py --reset

run:
	cd backend && .venv/Scripts/python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

health:
	curl -s http://127.0.0.1:8000/api/v1/health

test:
	cd backend && .venv/Scripts/python.exe -m pytest

clean-var:
	@echo "Removing local runtime state (var_data/*)..."
	rm -rf var_data/db/* var_data/logs/* var_data/exports/artifacts/* var_data/backups/snapshots/*
