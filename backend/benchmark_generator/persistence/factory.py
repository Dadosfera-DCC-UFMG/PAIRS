"""Single place that chooses a persistence backend for a run.

Backend is selected by the ``BENCHMARK_STORAGE`` env var (``sqlite`` default,
``json`` for the legacy files). Everything downstream depends only on the
repository Protocols, so swapping backends changes nothing else.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class RepositoryBundle:
    """The three repositories a pipeline run persists through."""

    sql_repo: object       # SQLRepository
    benchmark_repo: object  # BenchmarkRepository
    persona_repo: object   # PersonaRepository


def build_repositories(
    output_dir: str | Path,
    *,
    run_id: str = "default",
    backend: str | None = None,
) -> RepositoryBundle:
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    backend = (backend or os.getenv("BENCHMARK_STORAGE", "sqlite")).lower()

    if backend == "json":
        from benchmark_generator.domain.sql_repository import JSONSQLRepository
        from benchmark_generator.persistence import JSONBenchmarkRepository
        from benchmark_generator.persistence.persona_repository import JSONPersonaRepository

        return RepositoryBundle(
            sql_repo=JSONSQLRepository(str(output_dir / "sqls.json")),
            benchmark_repo=JSONBenchmarkRepository(str(output_dir / "benchmark.json")),
            persona_repo=JSONPersonaRepository(str(output_dir / "persona.json")),
        )

    if backend == "sqlite":
        from benchmark_generator.persistence.sqlite import (
            SQLiteBenchmarkRepository,
            SQLiteDatabase,
            SQLitePersonaRepository,
            SQLiteSQLRepository,
        )

        db = SQLiteDatabase(output_dir / "benchmark.db")
        return RepositoryBundle(
            sql_repo=SQLiteSQLRepository(db, run_id=run_id),
            benchmark_repo=SQLiteBenchmarkRepository(db, run_id=run_id),
            persona_repo=SQLitePersonaRepository(db, run_id=run_id),
        )

    raise ValueError(
        f"Unknown BENCHMARK_STORAGE backend: {backend!r} (expected 'sqlite' or 'json')"
    )


def build_run_repository(output_dir: str | Path):
    """Return the session registry for an output dir.

    Runs are session infrastructure, always SQLite-backed, independent of the
    artifact backend chosen by ``BENCHMARK_STORAGE``.
    """
    from benchmark_generator.persistence.run_repository import RunRepository
    from benchmark_generator.persistence.sqlite import SQLiteDatabase, SQLiteRunRepository

    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    repo: RunRepository = SQLiteRunRepository(SQLiteDatabase(output_dir / "benchmark.db"))
    return repo


def build_run_setup_repository(output_dir: str | Path):
    """Return the run-setup store for an output dir (SQLite, session infra)."""
    from benchmark_generator.persistence.run_setup_repository import RunSetupRepository
    from benchmark_generator.persistence.sqlite import SQLiteDatabase, SQLiteRunSetupRepository

    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    repo: RunSetupRepository = SQLiteRunSetupRepository(
        SQLiteDatabase(output_dir / "benchmark.db")
    )
    return repo
