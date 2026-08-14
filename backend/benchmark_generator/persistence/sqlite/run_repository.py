"""SQLite-backed RunRepository (session registry)."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from benchmark_generator.domain.run import Run, RunStage
from benchmark_generator.persistence.sqlite.database import SQLiteDatabase


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


class SQLiteRunRepository:
    """Stores runs in the shared per-output-dir SQLite file."""

    def __init__(self, db: str | Path | SQLiteDatabase):
        self._db = db if isinstance(db, SQLiteDatabase) else SQLiteDatabase(db)

    @staticmethod
    def _to_run(row) -> Run:
        return Run(
            id=row["id"],
            dataset_id=row["dataset_id"],
            label=row["label"],
            stage=RunStage(row["stage"]),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )

    def create(self, dataset_id: str, *, label: str | None = None) -> Run:
        run = Run(dataset_id=dataset_id, label=label)
        conn = self._db.connect()
        try:
            with conn:
                conn.execute(
                    "INSERT INTO run (id, dataset_id, label, stage, created_at, updated_at) "
                    "VALUES (?, ?, ?, ?, ?, ?)",
                    (
                        run.id,
                        run.dataset_id,
                        run.label,
                        run.stage.value,
                        run.created_at,
                        run.updated_at,
                    ),
                )
        finally:
            conn.close()
        return run

    def get(self, run_id: str) -> Run | None:
        conn = self._db.connect()
        try:
            row = conn.execute("SELECT * FROM run WHERE id = ?", (run_id,)).fetchone()
        finally:
            conn.close()
        return self._to_run(row) if row is not None else None

    def list(self) -> list[Run]:
        conn = self._db.connect()
        try:
            rows = conn.execute("SELECT * FROM run ORDER BY updated_at DESC").fetchall()
        finally:
            conn.close()
        return [self._to_run(r) for r in rows]

    def set_stage(self, run_id: str, stage: RunStage) -> None:
        conn = self._db.connect()
        try:
            with conn:
                conn.execute(
                    "UPDATE run SET stage = ?, updated_at = ? WHERE id = ?",
                    (stage.value, _now(), run_id),
                )
        finally:
            conn.close()

    def touch(self, run_id: str) -> None:
        conn = self._db.connect()
        try:
            with conn:
                conn.execute(
                    "UPDATE run SET updated_at = ? WHERE id = ?", (_now(), run_id)
                )
        finally:
            conn.close()
