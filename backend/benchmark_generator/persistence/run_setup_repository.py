"""Protocol for persisting a run's setup (schema, docs, connection target)."""

from __future__ import annotations

from typing import Protocol

from benchmark_generator.domain.run import RunSetup


class RunSetupRepository(Protocol):
    def save(self, setup: RunSetup) -> None:
        """Store (upsert) the setup for a run, keyed by run_id."""
        ...

    def get(self, run_id: str) -> RunSetup | None:
        """Return the stored setup for a run, or None if absent."""
        ...
