"""In-process cache of live RunContext objects, keyed by run id.

A RunContext holds a live database connection and an assembled
BenchmarkManager — expensive to rebuild on every request. Creating or
resuming a run assembles it once via PipelineService and keeps it here;
every other endpoint reuses the cached context. This is the HTTP API's
session state: the run's *durable* state lives in SQLite (via PipelineService),
this cache just avoids re-connecting to the database on each call.

Single-process only. Multi-worker deployments need a shared cache (e.g.
Redis) or sticky routing — out of scope for now.
"""

from __future__ import annotations

import threading

from benchmark_generator.service import RunContext


class SessionStore:
    def __init__(self) -> None:
        self._contexts: dict[str, RunContext] = {}
        self._lock = threading.Lock()

    def put(self, ctx: RunContext) -> None:
        with self._lock:
            self._contexts[ctx.run.id] = ctx

    def get(self, run_id: str) -> RunContext | None:
        with self._lock:
            return self._contexts.get(run_id)

    def drop(self, run_id: str) -> None:
        with self._lock:
            self._contexts.pop(run_id, None)


session_store = SessionStore()
