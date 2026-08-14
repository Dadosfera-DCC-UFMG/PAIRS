from __future__ import annotations

from fastapi.testclient import TestClient

from benchmark_generator.application.api.session_store import session_store
from benchmark_generator.domain.models import BenchmarkEntry, CurationStatus


def test_export_reflects_persisted_questions(client: TestClient, created_run: dict):
    run_id = created_run["id"]
    ctx = session_store.get(run_id)
    ctx.manager.add_question(BenchmarkEntry(
        dataset_id="ds1", question="q?", difficulty="simple",
        query_patterns=[], tables=[], sql="SELECT 1",
    ))
    ctx.manager.save_questions(ctx.benchmark_repo)

    resp = client.get(f"/runs/{run_id}/export")

    assert resp.status_code == 200
    [record] = resp.json()
    assert record["question"] == "q?"
    assert record["db_id"] == "ds1"


def test_export_excludes_rejected_by_default(client: TestClient, created_run: dict):
    run_id = created_run["id"]
    ctx = session_store.get(run_id)
    ctx.manager.add_question(BenchmarkEntry(
        dataset_id="ds1", question="bad", difficulty="simple",
        query_patterns=[], tables=[], status=CurationStatus.REJECTED,
    ))
    ctx.manager.save_questions(ctx.benchmark_repo)

    assert client.get(f"/runs/{run_id}/export").json() == []
    assert len(client.get(f"/runs/{run_id}/export?include_rejected=true").json()) == 1


def test_export_works_without_a_live_connection(client: TestClient, created_run: dict):
    run_id = created_run["id"]
    ctx = session_store.get(run_id)
    ctx.manager.add_question(BenchmarkEntry(
        dataset_id="ds1", question="q?", difficulty="simple", query_patterns=[], tables=[],
    ))
    ctx.manager.save_questions(ctx.benchmark_repo)
    session_store.drop(run_id)  # simulate: nobody resumed this run in this process

    resp = client.get(f"/runs/{run_id}/export")

    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_export_unknown_run_returns_empty(client: TestClient):
    resp = client.get("/runs/does-not-exist/export")
    assert resp.status_code == 200
    assert resp.json() == []
