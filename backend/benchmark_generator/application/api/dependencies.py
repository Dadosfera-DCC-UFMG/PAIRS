"""FastAPI dependencies: shared PipelineService and run-context lookup."""

from __future__ import annotations

import os
from pathlib import Path

from fastapi import HTTPException, Path as PathParam

from benchmark_generator.application.api.session_store import session_store
from benchmark_generator.service import PipelineService, RunContext
from benchmark_generator.util import in_repo


def _output_dir() -> Path:
    """Where the SQLite database (and everything else persisted) lives.

    Anchored to the repository root — where ``output/`` sits, next to the
    compose files — not to the process's launch directory: a bare
    ``Path("output")`` default would resolve against whatever cwd the API
    happened to be started from, so launching it from ``backend/`` rather
    than the root would silently point at a *different* benchmark.db — no
    data actually lost, just unreachable. ``BENCHMARK_OUTPUT_DIR``, if set,
    is still honored as given (explicit choice, including relative paths).
    """
    env_value = os.getenv("BENCHMARK_OUTPUT_DIR")
    if env_value:
        return Path(env_value)
    return in_repo("output")


_service: PipelineService | None = None


def get_service() -> PipelineService:
    global _service
    if _service is None:
        _service = PipelineService(_output_dir())
    return _service


def get_run_context(run_id: str = PathParam(...)) -> RunContext:
    """Fetch the live context for a run, requiring it to be connected first.

    :raises HTTPException 404: if the run isn't in the in-process cache — the
        caller must ``POST /runs`` or ``POST /runs/{id}/resume`` first.
    """
    ctx = session_store.get(run_id)
    if ctx is None:
        raise HTTPException(
            status_code=404,
            detail=f"Run {run_id} is not connected. Resume it first.",
        )
    return ctx
