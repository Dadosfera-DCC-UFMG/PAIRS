"""Convert curated benchmark state into the export JSON shape.

The exported record is intentionally flat and stable — the format a consumer
of the benchmark downloads — independent of internal domain fields:

    id, parent_id, db_id, question, difficulty, sql, persona
"""

from __future__ import annotations

from dataclasses import asdict, dataclass

from benchmark_generator.domain.models import (
    BenchmarkEntry,
    CurationStatus,
    serialize_benchmark_identifier,
)


@dataclass
class BenchmarkExportEntry:
    id: str | int
    parent_id: str | int | None
    db_id: str
    question: str
    difficulty: str
    sql: str | None
    persona: str | None

    @classmethod
    def from_entry(cls, e: BenchmarkEntry) -> "BenchmarkExportEntry":
        return cls(
            id=serialize_benchmark_identifier(e.id),
            parent_id=(
                serialize_benchmark_identifier(e.parent_id)
                if e.parent_id is not None else None
            ),
            db_id=e.dataset_id,
            question=e.question,
            difficulty=e.difficulty,
            sql=e.sql,
            persona=e.persona.role if e.persona else None,
        )


def build_benchmark_export(
    entries: list[BenchmarkEntry],
    *,
    include_rejected: bool = False,
) -> list[dict]:
    """Map benchmark entries to the flat export records.

    :param include_rejected: When ``False`` (default), entries whose curation
        status is ``REJECTED`` are omitted — the download is the curated set.
    """
    return [
        asdict(BenchmarkExportEntry.from_entry(e))
        for e in entries
        if include_rejected or e.status is not CurationStatus.REJECTED
    ]
