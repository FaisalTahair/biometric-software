"""Standalone demo data utility.

Usage (from the ``backend`` directory):

    .venv\\Scripts\\python.exe scripts\\seed_demo.py --seed
    .venv\\Scripts\\python.exe scripts\\seed_demo.py --reset

``--seed`` wipes demo/business rows and inserts the full deterministic dataset
mirrored from the frontend fixtures.  ``--reset`` only wipes demo/business rows
while preserving the four RBAC role definitions and the configured database.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.config import settings  # noqa: E402
from app.db.init import init_database  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402
from app.services.seed import seed_demo_data, wipe_demo_data  # noqa: E402


def _print_summary(title: str, values: dict[str, int | str]) -> None:
    print(f"\n{title}")
    print("-" * len(title))
    width = max(len(key) for key in values)
    for key, value in values.items():
        print(f"{key.replace('_', ' '):<{width}}  {value}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Seed or reset the off-device LAN console demo dataset.",
    )
    parser.add_argument(
        "--seed",
        action="store_true",
        help="Apply migrations and insert the full deterministic demo dataset.",
    )
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Delete demo/business rows, keeping RBAC roles and the database file.",
    )
    parser.add_argument(
        "--no-migrate",
        action="store_true",
        help="Skip the Alembic upgrade step (database must already be current).",
    )
    args = parser.parse_args(argv)

    if not (args.seed or args.reset):
        parser.error("choose --seed or --reset")

    settings.ensure_directories()
    init_database(migrate=not args.no_migrate)

    print(f"var_data : {settings.var_data_dir}")
    print(f"database : {settings.sqlite_database_path if settings.is_sqlite else '<remote>'}")

    with SessionLocal() as session:
        if args.seed:
            summary = seed_demo_data(session)
            _print_summary("Demo dataset seeded", summary)
            print(
                "\nDemo sign-ins: admin / Admin@12345 | hr.manager / Hr@123456 "
                "| operator / Oper@1234 | auditor / Audit@1234"
            )
            return 0

        counts = wipe_demo_data(session)
        _print_summary(
            "Demo dataset reset (RBAC roles preserved)",
            {"wiped_rows": sum(counts.values()), **counts},
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
