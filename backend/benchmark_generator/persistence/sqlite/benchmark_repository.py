"""SQLite-backed BenchmarkRepository."""

from __future__ import annotations

import json
from typing import cast

from benchmark_generator import BenchmarkEntry
from benchmark_generator.domain.models import (
    CurationStatus,
    Persona,
    QueryPattern,
    QuestionDifficulty,
    parse_benchmark_identifier,
    serialize_benchmark_identifier,
)
from benchmark_generator.persistence.sqlite._base import SQLiteRepositoryBase


class SQLiteBenchmarkRepository(SQLiteRepositoryBase):
    """Stores BenchmarkEntry rows for a run. Same load/save contract as the JSON one."""

    _table = "benchmark_entry"

    def load(self) -> list[BenchmarkEntry]:
        conn = self._db.connect()
        try:
            rows = conn.execute(
                "SELECT entry_id, parent_id, dataset_id, question, difficulty, "
                "query_patterns, tables, evidence, sql, persona_role, persona_desc, "
                "status, status_reason "
                "FROM benchmark_entry WHERE run_id = ? ORDER BY position",
                (self._run_id,),
            ).fetchall()
        finally:
            conn.close()

        entries: list[BenchmarkEntry] = []
        for r in rows:
            persona = (
                Persona(role=r["persona_role"], description=r["persona_desc"] or "")
                if r["persona_role"] is not None
                else None
            )
            entries.append(
                BenchmarkEntry(
                    dataset_id=r["dataset_id"],
                    question=r["question"],
                    difficulty=cast(QuestionDifficulty, r["difficulty"]),
                    query_patterns=cast(list[QueryPattern], json.loads(r["query_patterns"])),
                    tables=json.loads(r["tables"]),
                    id=parse_benchmark_identifier(json.loads(r["entry_id"])),
                    parent_id=(
                        parse_benchmark_identifier(json.loads(r["parent_id"]))
                        if r["parent_id"] is not None
                        else None
                    ),
                    evidence=r["evidence"],
                    sql=r["sql"],
                    persona=persona,
                    status=(
                        CurationStatus(r["status"]) if r["status"] else CurationStatus.PENDING
                    ),
                    status_reason=r["status_reason"],
                )
            )
        return entries

    def save(self, questions: list[BenchmarkEntry]) -> None:
        conn = self._db.connect()
        try:
            with conn:
                self._clear(conn)
                conn.executemany(
                    "INSERT INTO benchmark_entry "
                    "(run_id, position, entry_id, parent_id, dataset_id, question, difficulty, "
                    "query_patterns, tables, evidence, sql, persona_role, persona_desc, "
                    "status, status_reason) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    [
                        (
                            self._run_id,
                            pos,
                            json.dumps(serialize_benchmark_identifier(e.id)),
                            (
                                json.dumps(serialize_benchmark_identifier(e.parent_id))
                                if e.parent_id is not None
                                else None
                            ),
                            e.dataset_id,
                            e.question,
                            e.difficulty,
                            json.dumps(list(e.query_patterns)),
                            json.dumps(list(e.tables)),
                            e.evidence,
                            e.sql,
                            e.persona.role if e.persona else None,
                            e.persona.description if e.persona else None,
                            e.status.value,
                            e.status_reason,
                        )
                        for pos, e in enumerate(questions)
                    ],
                )
        finally:
            conn.close()
