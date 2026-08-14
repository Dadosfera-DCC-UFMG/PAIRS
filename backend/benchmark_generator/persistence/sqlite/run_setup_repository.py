"""SQLite-backed RunSetupRepository."""

from __future__ import annotations

from pathlib import Path

from benchmark_generator.domain.run import RunSetup
from benchmark_generator.persistence.sqlite.database import SQLiteDatabase


class SQLiteRunSetupRepository:
    """Stores one setup row per run in the shared SQLite file."""

    def __init__(self, db: str | Path | SQLiteDatabase):
        self._db = db if isinstance(db, SQLiteDatabase) else SQLiteDatabase(db)

    def save(self, setup: RunSetup) -> None:
        conn = self._db.connect()
        try:
            with conn:
                conn.execute(
                    "INSERT INTO run_setup "
                    "(run_id, dataset_id, ddl, documentation, sql_dialect, "
                    "db_host, db_port, db_name, db_user) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) "
                    "ON CONFLICT(run_id) DO UPDATE SET "
                    "dataset_id=excluded.dataset_id, ddl=excluded.ddl, "
                    "documentation=excluded.documentation, sql_dialect=excluded.sql_dialect, "
                    "db_host=excluded.db_host, db_port=excluded.db_port, "
                    "db_name=excluded.db_name, db_user=excluded.db_user",
                    (
                        setup.run_id,
                        setup.dataset_id,
                        setup.ddl,
                        setup.documentation,
                        setup.sql_dialect,
                        setup.db_host,
                        setup.db_port,
                        setup.db_name,
                        setup.db_user,
                    ),
                )
        finally:
            conn.close()

    def get(self, run_id: str) -> RunSetup | None:
        conn = self._db.connect()
        try:
            row = conn.execute(
                "SELECT * FROM run_setup WHERE run_id = ?", (run_id,)
            ).fetchone()
        finally:
            conn.close()
        if row is None:
            return None
        return RunSetup(
            run_id=row["run_id"],
            dataset_id=row["dataset_id"],
            ddl=row["ddl"],
            documentation=row["documentation"],
            sql_dialect=row["sql_dialect"],
            db_host=row["db_host"],
            db_port=row["db_port"],
            db_name=row["db_name"],
            db_user=row["db_user"],
        )
