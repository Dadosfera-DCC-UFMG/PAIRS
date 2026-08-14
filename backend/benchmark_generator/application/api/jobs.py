"""In-process background jobs for the API's heavy, LLM-driven generation steps.

Generation (initial SQL, persona-driven questions, paraphrases) can take
minutes and makes many LLM calls — unfit for a synchronous request/response
cycle. A job runs the call on a background thread; the client polls
``GET /runs/{run_id}/jobs/{job_id}`` for status instead of holding a
connection open.

Scope matches the rest of the API's session model (see SessionStore): a
single in-process registry, keyed by job id. No persistence, no queue, no
multi-worker coordination — restarting the process loses in-flight jobs.
That is an accepted limitation for now, not an oversight: a durable queue
(Celery/RQ/arq + Redis) is the natural next step if this needs to survive
restarts or scale beyond one process, but it's a bigger architectural change
than the current single-file SQLite/in-memory-session design warrants.
"""

from __future__ import annotations

import threading
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from typing import Callable
from uuid import uuid4


class JobStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"


class JobPhase(str, Enum):
    """Truthful coarse phases shared by every generation job.

    Progress is intentionally separate: a phase may take time without exposing
    countable work, while validation/processing phases can report real units.
    """

    QUEUED = "queued"
    GENERATING = "generating"
    VALIDATING = "validating"
    SAVING = "saving"
    COMPLETED = "completed"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


@dataclass
class Job:
    run_id: str
    kind: str
    id: str = field(default_factory=lambda: uuid4().hex)
    status: JobStatus = JobStatus.PENDING
    phase: JobPhase = JobPhase.QUEUED
    progress_done: int = 0
    progress_total: int = 0
    result: dict | None = None
    error: str | None = None
    created_at: str = field(default_factory=_now)
    updated_at: str = field(default_factory=_now)
    agent_configuration_id: str | None = None
    agent_configuration_name: str | None = None


class JobStore:
    """Runs and tracks background jobs. One instance per API process."""

    def __init__(self) -> None:
        self._jobs: dict[str, Job] = {}
        self._lock = threading.Lock()

    def submit(
        self,
        run_id: str,
        kind: str,
        fn: Callable[[Job], dict],
        *,
        agent_configuration_id: str | None = None,
        agent_configuration_name: str | None = None,
    ) -> Job:
        """Start *fn* on a background thread, tracked as a new Job.

        *fn* receives the Job so it can report progress via
        :meth:`report_progress`, and must return a JSON-serializable dict
        stored as the job's result on success.
        """
        job = Job(
            run_id=run_id,
            kind=kind,
            agent_configuration_id=agent_configuration_id,
            agent_configuration_name=agent_configuration_name,
        )
        with self._lock:
            self._jobs[job.id] = job

        def _run() -> None:
            job.status = JobStatus.RUNNING
            job.updated_at = _now()
            try:
                job.result = fn(job)
                job.status = JobStatus.SUCCEEDED
                job.phase = JobPhase.COMPLETED
            except Exception as exc:  # noqa: BLE001 — captured for the client to poll
                job.status = JobStatus.FAILED
                job.error = str(exc)
            job.updated_at = _now()

        threading.Thread(target=_run, name=f"job-{job.id}", daemon=True).start()
        return job

    def report_phase(self, job: Job, phase: JobPhase) -> None:
        job.phase = phase
        job.updated_at = _now()

    def report_progress(
        self,
        job: Job,
        done: int,
        total: int,
        *,
        phase: JobPhase | None = None,
    ) -> None:
        job.progress_done = done
        job.progress_total = total
        if phase is not None:
            job.phase = phase
        job.updated_at = _now()

    def get(self, job_id: str) -> Job | None:
        with self._lock:
            return self._jobs.get(job_id)

    def list_for_run(self, run_id: str) -> list[Job]:
        with self._lock:
            return [j for j in self._jobs.values() if j.run_id == run_id]

    def active_for_run(self, run_id: str) -> Job | None:
        """The run's pending-or-running job, if any.

        Callers that reject a request because of it should hand the client
        this job so it can attach to the work already in flight instead of
        being told to try again later.
        """
        with self._lock:
            for job in self._jobs.values():
                if job.run_id == run_id and job.status in {
                    JobStatus.PENDING,
                    JobStatus.RUNNING,
                }:
                    return job
        return None

    def has_active_for_run(self, run_id: str) -> bool:
        return self.active_for_run(run_id) is not None


job_store = JobStore()
