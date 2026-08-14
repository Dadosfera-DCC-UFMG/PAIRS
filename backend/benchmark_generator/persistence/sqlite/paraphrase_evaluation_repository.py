"""SQLite-backed ParaphraseEvaluationRepository."""

from __future__ import annotations

import json

from benchmark_generator.domain.models import (
    ParaphraseEvaluation,
    parse_benchmark_identifier,
    serialize_benchmark_identifier,
)
from benchmark_generator.persistence.sqlite._base import SQLiteRepositoryBase


class SQLiteParaphraseEvaluationRepository(SQLiteRepositoryBase):
    """Stores ParaphraseEvaluation rows for a run. Same load/save contract as the JSON one."""

    _table = "paraphrase_evaluation"

    def load(self) -> list[ParaphraseEvaluation]:
        conn = self._db.connect()
        try:
            rows = conn.execute(
                "SELECT parent_id, child_id, method, score, parent_question, child_question, details "
                "FROM paraphrase_evaluation WHERE run_id = ? ORDER BY position",
                (self._run_id,),
            ).fetchall()
        finally:
            conn.close()

        return [
            ParaphraseEvaluation(
                parent_id=parse_benchmark_identifier(json.loads(r["parent_id"])),
                child_id=parse_benchmark_identifier(json.loads(r["child_id"])),
                method=r["method"],
                score=r["score"],
                parent_question=r["parent_question"],
                child_question=r["child_question"],
                details=json.loads(r["details"]) if r["details"] is not None else None,
            )
            for r in rows
        ]

    def save(self, evaluations: list[ParaphraseEvaluation]) -> None:
        conn = self._db.connect()
        try:
            with conn:
                self._clear(conn)
                conn.executemany(
                    "INSERT INTO paraphrase_evaluation "
                    "(run_id, position, parent_id, child_id, method, score, "
                    "parent_question, child_question, details) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    [
                        (
                            self._run_id,
                            pos,
                            json.dumps(serialize_benchmark_identifier(e.parent_id)),
                            json.dumps(serialize_benchmark_identifier(e.child_id)),
                            e.method,
                            e.score,
                            e.parent_question,
                            e.child_question,
                            json.dumps(e.details) if e.details is not None else None,
                        )
                        for pos, e in enumerate(evaluations)
                    ],
                )
        finally:
            conn.close()
