"""Shared plumbing for SQLite repositories."""

from __future__ import annotations

from pathlib import Path

from benchmark_generator.persistence.sqlite.database import SQLiteDatabase

DEFAULT_RUN_ID = "default"


class SQLiteRepositoryBase:
    """Resolves a db handle + run scope; subclasses own their table."""

    #: table this repository replaces wholesale on ``save``.
    _table: str = ""

    def __init__(
        self,
        db: str | Path | SQLiteDatabase,
        run_id: str = DEFAULT_RUN_ID,
    ):
        self._db = db if isinstance(db, SQLiteDatabase) else SQLiteDatabase(db)
        self._run_id = run_id

    def _clear(self, conn) -> None:
        conn.execute(f"DELETE FROM {self._table} WHERE run_id = ?", (self._run_id,))
