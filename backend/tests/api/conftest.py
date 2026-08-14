from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

import benchmark_generator.application.api.dependencies as api_deps
import benchmark_generator.service.pipeline_service as pipeline_service_module
from benchmark_generator.application.api.app import app
from benchmark_generator.application.api.jobs import job_store
from benchmark_generator.application.api.session_store import session_store
from benchmark_generator.service import PipelineService
from tests.conftest import FakeConnection


@pytest.fixture(autouse=True)
def _isolated_api_state(tmp_path, monkeypatch):
    """Point the API at a throwaway service and wipe the module-level caches.

    dependencies._service and the two stores are process-global singletons by
    design (see application/api/dependencies.py, session_store.py,
    jobs.py) — tests must reset them so runs from one test can't leak into
    another.
    """
    monkeypatch.setattr(pipeline_service_module, "PostgresConnection", FakeConnection)
    api_deps._service = PipelineService(
        tmp_path / "output", prompts_dir=tmp_path, llm_service=object(), prompt_builder=object()
    )
    session_store._contexts.clear()
    job_store._jobs.clear()
    yield


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture
def run_payload() -> dict:
    return dict(
        dataset_id="ds1",
        ddl="CREATE TABLE t(x int);",
        documentation="docs",
        db_host="h",
        db_port=5432,
        db_name="d",
        db_user="u",
        db_password="secret",
    )


@pytest.fixture
def created_run(client: TestClient, run_payload: dict) -> dict:
    """POST /runs and return the parsed RunResponse body."""
    resp = client.post("/runs", json=run_payload)
    assert resp.status_code == 201, resp.text
    return resp.json()
