# Off-Device LAN Web Console

Bid No. `GEM/2026/B/7906140` — biometric attendance capture with an off-device
LAN web console.

- `frontend/` — React/Vite console (treated as read-only in this step).
- `backend/` — FastAPI service, SQLAlchemy schema, Alembic migrations, demo seed
  and health endpoint. See [`backend/README.md`](backend/README.md).
- `var_data/` — runtime isolation root (database, photos, exports, updates,
  backups, keys, logs). Created automatically; safe to keep out of version control.
- `deploy/` — nginx/systemd deployment assets.

## Quick start

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.venv\Scripts\python.exe scripts\seed_demo.py --seed
.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Then open `http://127.0.0.1:8000/api/v1/health` or `/docs`.
