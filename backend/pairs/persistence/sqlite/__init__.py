"""SQLite implementations of the pipeline persistence Protocols.

Structurally interchangeable with the JSON repositories: same ``load``/``save``
signatures, backed by a single per-output-dir SQLite file scoped by ``run_id``.
"""

from pairs.persistence.sqlite.benchmark_repository import SQLiteBenchmarkRepository
from pairs.persistence.sqlite.database import SQLiteDatabase
from pairs.persistence.sqlite.paraphrase_evaluation_repository import (
    SQLiteParaphraseEvaluationRepository,
)
from pairs.persistence.sqlite.persona_repository import SQLitePersonaRepository
from pairs.persistence.sqlite.run_repository import SQLiteRunRepository
from pairs.persistence.sqlite.run_setup_repository import SQLiteRunSetupRepository
from pairs.persistence.sqlite.sql_repository import SQLiteSQLRepository

__all__ = [
    "SQLiteDatabase",
    "SQLiteSQLRepository",
    "SQLiteBenchmarkRepository",
    "SQLitePersonaRepository",
    "SQLiteParaphraseEvaluationRepository",
    "SQLiteRunRepository",
    "SQLiteRunSetupRepository",
]
