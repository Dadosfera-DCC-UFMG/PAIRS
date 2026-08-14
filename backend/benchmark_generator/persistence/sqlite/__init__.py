"""SQLite implementations of the pipeline persistence Protocols.

Structurally interchangeable with the JSON repositories: same ``load``/``save``
signatures, backed by a single per-output-dir SQLite file scoped by ``run_id``.
"""

from benchmark_generator.persistence.sqlite.benchmark_repository import SQLiteBenchmarkRepository
from benchmark_generator.persistence.sqlite.database import SQLiteDatabase
from benchmark_generator.persistence.sqlite.paraphrase_evaluation_repository import (
    SQLiteParaphraseEvaluationRepository,
)
from benchmark_generator.persistence.sqlite.persona_repository import SQLitePersonaRepository
from benchmark_generator.persistence.sqlite.run_repository import SQLiteRunRepository
from benchmark_generator.persistence.sqlite.run_setup_repository import SQLiteRunSetupRepository
from benchmark_generator.persistence.sqlite.sql_repository import SQLiteSQLRepository

__all__ = [
    "SQLiteDatabase",
    "SQLiteSQLRepository",
    "SQLiteBenchmarkRepository",
    "SQLitePersonaRepository",
    "SQLiteParaphraseEvaluationRepository",
    "SQLiteRunRepository",
    "SQLiteRunSetupRepository",
]
