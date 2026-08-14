from __future__ import annotations

from fastapi.testclient import TestClient

from benchmark_generator.application.api.routers.runs import PREVIEW_TIMEOUT_MS
from benchmark_generator.application.api.session_store import session_store


def test_preview_returns_rows(client: TestClient, created_run: dict):
    run_id = created_run["id"]
    ctx = session_store.get(run_id)
    ctx.db_connection.fetch_all_result = [{"x": 1}, {"x": 2}]

    resp = client.post(f"/runs/{run_id}/preview", json={"sql": "SELECT x FROM t"})

    assert resp.status_code == 200
    body = resp.json()
    assert body["rows"] == [{"x": 1}, {"x": 2}]
    assert body["truncated"] is False
    assert body["total"] is None


def test_preview_reports_truncation_and_total(client: TestClient, created_run: dict):
    run_id = created_run["id"]
    ctx = session_store.get(run_id)
    ctx.db_connection.fetch_all_result = [{"x": i} for i in range(21)]
    ctx.db_connection.fetch_one_result = {"total": 500}

    resp = client.post(f"/runs/{run_id}/preview", json={"sql": "SELECT x FROM t", "limit": 20})

    body = resp.json()
    assert len(body["rows"]) == 20
    assert body["truncated"] is True
    assert body["total"] == 500


def test_preview_empty_sql_is_422(client: TestClient, created_run: dict):
    resp = client.post(f"/runs/{created_run['id']}/preview", json={"sql": "   "})
    assert resp.status_code == 422


def test_preview_db_error_is_422(client: TestClient, created_run: dict):
    run_id = created_run["id"]
    ctx = session_store.get(run_id)

    def _raise(_q):
        raise RuntimeError("syntax error")

    ctx.db_connection.fetch_all = _raise

    resp = client.post(f"/runs/{run_id}/preview", json={"sql": "SELECT bad"})

    assert resp.status_code == 422
    assert "syntax error" in resp.json()["detail"]


def test_preview_requires_connected_run(client: TestClient, created_run: dict):
    run_id = created_run["id"]
    session_store.drop(run_id)

    resp = client.post(f"/runs/{run_id}/preview", json={"sql": "SELECT 1"})

    assert resp.status_code == 404


def test_preview_limit_is_bounded(client, created_run):
    """Rows are serialised into the response and pasted into the LIMIT clause."""
    resp = client.post(
        f"/runs/{created_run['id']}/preview", json={"sql": "SELECT 1", "limit": 100000}
    )

    assert resp.status_code == 422


def test_preview_runs_under_a_statement_timeout(client, created_run):
    """A runaway preview holds the connection lock every job also needs."""
    client.post(f"/runs/{created_run['id']}/preview", json={"sql": "SELECT 1"})

    ctx = session_store.get(created_run["id"])
    assert ctx.db_connection.statement_timeouts == [PREVIEW_TIMEOUT_MS]
