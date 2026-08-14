"""SQLite-backed SQLRepository."""

from __future__ import annotations

import json
from uuid import uuid4

from benchmark_generator.domain.models import CurationStatus, DetailedSQL
from benchmark_generator.persistence.sqlite._base import SQLiteRepositoryBase


class SQLiteSQLRepository(SQLiteRepositoryBase):
    """Stores DetailedSQL rows for a run. Same load/save contract as the JSON one."""

    _table = "sql_query"

    def load(self) -> list[DetailedSQL]:
        conn = self._db.connect()
        try:
            rows = conn.execute(
                "SELECT item_id, sql, dialect, description, difficulty, tables, "
                "query_patterns, status, status_reason "
                "FROM sql_query WHERE run_id = ? ORDER BY position",
                (self._run_id,),
            ).fetchall()
        finally:
            conn.close()

        return [
            DetailedSQL(
                sql=r["sql"],
                dialect=r["dialect"],
                description=r["description"],
                difficulty=r["difficulty"],
                tables=json.loads(r["tables"]),
                query_patterns=json.loads(r["query_patterns"]),
                id=r["item_id"] or uuid4().hex,
                status=CurationStatus(r["status"]) if r["status"] else CurationStatus.PENDING,
                status_reason=r["status_reason"],
            )
            for r in rows
        ]

    def save(self, sqls: list[DetailedSQL]) -> None:
        conn = self._db.connect()
        try:
            with conn:  # single transaction
                self._clear(conn)
                conn.executemany(
                    "INSERT INTO sql_query "
                    "(run_id, position, item_id, sql, dialect, description, difficulty, "
                    "tables, query_patterns, status, status_reason) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    [
                        (
                            self._run_id,
                            pos,
                            e.id,
                            e.sql,
                            e.dialect,
                            e.description,
                            e.difficulty,
                            json.dumps(list(e.tables)),
                            json.dumps(list(e.query_patterns)),
                            e.status.value,
                            e.status_reason,
                        )
                        for pos, e in enumerate(sqls)
                    ],
                )
        finally:
            conn.close()
