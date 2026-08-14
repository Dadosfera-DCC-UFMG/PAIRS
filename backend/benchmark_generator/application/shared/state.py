from __future__ import annotations

from dataclasses import dataclass, field

from benchmark_generator.util import repo_root

PROJECT_ROOT = repo_root()


@dataclass
class AppState:
    """Everything the wizard needs, entirely API-backed.

    No domain/service objects live here anymore — ``run_id`` is the only
    identity the UI holds; every other piece of state is fetched from the API
    on demand. See ``application/web/api_client.py``.
    """

    # Session identity: scopes every API call, carried in the URL (?run=)
    # and mirrored to the browser's localStorage for recovery.
    run_id: str | None = None
    run: dict | None = None  # cached RunResponse, refreshed after mutations

    # Dataset + DB form fields (step 1). ddl/documentation hold the raw
    # uploaded file *content*, not a path — the API is the only thing that
    # reads them.
    dataset_id: str = "datasus"
    ddl: str = ""
    documentation: str = ""
    db_host: str = "localhost"
    db_port: str = "5433"
    db_name: str = "datalake_db2"
    db_user: str = "datalake_user"
    db_password: str = ""

    # difficulty config (step 2) + personas (step 4, synced with the API)
    difficulties: dict = field(default_factory=lambda: {"simple": 2, "medium": 2, "hard": 2})
    personas: list[dict] = field(default_factory=list)

    # kind -> job_id for jobs currently in flight, so a background job survives
    # navigating away from the step that started it.
    active_jobs: dict = field(default_factory=dict)
    agent_configuration_id: str | None = None
    agent_configuration_name: str | None = None

    @property
    def is_connected(self) -> bool:
        return self.run_id is not None and self.run is not None
