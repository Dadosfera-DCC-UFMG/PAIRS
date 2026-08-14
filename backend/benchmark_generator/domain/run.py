"""Session identity for a pipeline run.

A :class:`Run` is the stable handle a session hangs off: it owns a ``run_id``
that scopes every persisted artifact (SQLs, questions, personas) and records
which stage the session reached. This is the identity the web app carries in
the URL and the future HTTP API exposes as its session handle.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from uuid import uuid4


class RunStage(str, Enum):
    """Coarse pipeline position, mirroring the wizard steps."""

    SETUP = "setup"            # step 1: dataset + DB connection
    SQL_GENERATION = "sql_generation"   # step 2
    SQL_REVIEW = "sql_review"      # step 3
    QUESTIONS = "questions"        # step 4: personas + questions
    PARAPHRASE = "paraphrase"      # step 5


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_run_id() -> str:
    return uuid4().hex


@dataclass
class Run:
    dataset_id: str
    id: str = field(default_factory=new_run_id)
    label: str | None = None
    stage: RunStage = RunStage.SETUP
    created_at: str = field(default_factory=_now)
    updated_at: str = field(default_factory=_now)


@dataclass
class RunSetup:
    """Everything needed to rebuild a run's manager without human interaction.

    Stores the *content* of the schema and documentation (not the ephemeral
    upload paths) plus the connection target. The database password is
    deliberately excluded — it is supplied per session/request, never persisted.
    """

    run_id: str
    dataset_id: str
    ddl: str
    documentation: str | None = None
    sql_dialect: str = "postgres"

    db_host: str | None = None
    db_port: int | None = None
    db_name: str | None = None
    db_user: str | None = None
