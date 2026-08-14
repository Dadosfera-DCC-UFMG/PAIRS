"""Protocol for storing and retrieving pipeline runs (session registry)."""

from __future__ import annotations

from typing import Protocol

from benchmark_generator.domain.run import Run, RunStage


class RunRepository(Protocol):
    def create(self, dataset_id: str, *, label: str | None = None) -> Run:
        """Register a new run and return it (with a fresh id)."""
        ...

    def get(self, run_id: str) -> Run | None:
        """Return the run with this id, or None if unknown."""
        ...

    def list(self) -> list[Run]:
        """Return all known runs, most recently updated first."""
        ...

    def set_stage(self, run_id: str, stage: RunStage) -> None:
        """Advance a run's stage and bump its updated_at."""
        ...

    def touch(self, run_id: str) -> None:
        """Bump a run's updated_at (activity marker)."""
        ...
