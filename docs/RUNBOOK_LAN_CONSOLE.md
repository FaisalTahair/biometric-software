# Runbook — LAN Console (Production)

Operational guide for the Biometric LAN web console. Covers startup, health
checks, `var_data/` backup & restore, SQLite integrity verification, code
updates, and basic troubleshooting. Does not change application code.

Facts referenced from `backend/app/main.py` and `backend/app/core/paths.py`:

- Startup runs, in order: `settings.ensure_directories()` → `settings.load_secret_key()` → `init_database()` (Alembic to `head` + ensures the four RBAC roles). The `var_data/` tree is created on first boot if missing.
- Root `GET /` returns service name, version, environment, and the health URL.
- Health URL is `<API_V1_PREFIX>/health` (default prefix `/api/v1`, from settings).
- All artifacts live under `settings.var_data_dir` (`var_data/`), guarded by `safe_artifact_path` (no absolute paths, no escaping the base dir).
- Database is SQLite when `settings.is_sqlite` is true, otherwise a remote DB.
- `/docs`, `/redoc`, `/openapi.json` only exist when `settings.docs_enabled` is true.

---

## 1. Startup (LAN host)

1. Configure the backend settings (`app.core.config`): `app_env`, `var_data_dir`, database URL/`is_sqlite`, `api_v1_prefix`, `cors_origin_list`, `docs_enabled`. Keep `var_data_dir` on a persistent, backed-up volume.
2. Start the API (uvicorn/gunicorn per your service unit), binding the LAN interface, e.g. `0.0.0.0:<port>`.
3. Confirm the startup log line `Console ready · env=… · var_data=… · db=sqlite|remote`.
4. Start the frontend: serve the built `dist/` (Vite build) behind the same LAN host/reverse proxy, or `npm run preview` for a smoke test (port 4173).

First boot is the only schema step: Alembic migrates to `head` and seeds the four roles. A boot that fails here is a migration/permission error, not a code error — see §6.

## 2. Health checks

- `GET http://<host>:<port>/` → JSON with `health` pointing at the health endpoint. Use as a liveness probe.
- `GET http://<host>:<port><API_V1_PREFIX>/health` → readiness probe. Must be 200.
- Confirm the frontend loads and can reach the API (CORS origin must match the browser origin; otherwise requests fail in the browser console, not the server log).

Automate: curl the root and health URLs on a short interval from the LAN monitoring host, alert on non-200.

## 3. `var_data/` — backup and restore

`var_data/` is the only stateful component: SQLite database, local signing key, and stored artifacts. Code is stateless (§5). Losing `var_data/` means losing attendance/audit data and the signing key.

### Backup

1. Prefer a **quiesced copy**: stop the API, then copy the whole `var_data/` directory. This guarantees a consistent SQLite file.
2. If a hot copy is required, snapshot the filesystem/volume (not a raw file copy) so the DB is captured atomically. Do **not** copy a live SQLite file while writes are in flight.
3. Record the app version and timestamp with each snapshot (e.g. `var_data-<version>-<UTC date>.tar.gz`).
4. Verify every backup before trusting it (§4).

### Restore

1. Stop the API.
2. Move the current `var_data/` aside (do not delete until verified).
3. Extract the snapshot to the configured `var_data_dir`; restore file ownership/permissions so the service user can read the signing key and write the DB.
4. Run the integrity check (§4) on the restored DB.
5. Start the API; confirm the `Console ready` log, then the health checks (§2).

## 4. SQLite integrity verification

Run before trusting a backup and after any restore or unclean shutdown:

```
sqlite3 <var_data_dir>/<db-file> "PRAGMA integrity_check;"
```

- Expect exactly `ok`.
- If it reports errors, the file is corrupt: restore the last verified snapshot rather than attempting in-place repair. Check free disk space and that nothing copied a live DB file.
- For a periodic spot check, also run `PRAGMA quick_check;` (faster, less thorough).

Only applicable when `is_sqlite` is true; for a remote database use the DB engine's own integrity tooling.

## 5. Stateless code updates vs `var_data/` persistence

- **Code is stateless.** Deploying a new version replaces application code and the built frontend only. Never overwrite or delete `var_data/` during an update.
- Updates may run Alembic migrations on next boot (startup `init_database()`). Back up `var_data/` *before* deploying a version that changes migrations, so a failed migration can be rolled back by restoring the pre-update snapshot and the previous code.
- Rollback = restore previous code + restore the matching `var_data/` snapshot (schema and code versions must agree).
- Signing key lives in `var_data/`; carrying it across updates keeps issued tokens/artifacts valid. Do not regenerate it on update unless intentionally rotating.

## 6. Troubleshooting

| Symptom | Check |
|---|---|
| API won't start, schema/Alembic error | DB writable? Migrations at `head`? Disk space? Restore last good `var_data/` if the DB is corrupt (§4). |
| `Console ready` never logged | Startup failed at directories, signing key, or DB init — read the traceback above it. |
| Health returns non-200 | Remote DB down / wrong DB URL, or migrations failed. Check `var_data` path and DB settings. |
| `/docs` 404 | Expected when `docs_enabled` is false. |
| Browser can't reach API (CORS) | `cors_origin_list` must include the exact frontend origin (scheme+host+port). |
| Artifact read/write 4xx | Filename absolute or escaping `var_data/` — rejected by `safe_artifact_path` by design. |
| Port already in use | Another instance or stale process holds the port; stop it before starting. |
| Frontend blank / old build | Rebuild (`npm run build`) and redeploy `dist/`; check the build output served by the proxy. |

Escalate with: app version, `app_env`, last startup log lines, health response body, and `PRAGMA integrity_check` output.
