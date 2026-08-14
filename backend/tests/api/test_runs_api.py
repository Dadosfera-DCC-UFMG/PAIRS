from __future__ import annotations

from fastapi.testclient import TestClient

from benchmark_generator.application.api.session_store import session_store


def test_create_run_returns_201_and_caches_live_context(client: TestClient, run_payload: dict):
    resp = client.post("/runs", json=run_payload)

    assert resp.status_code == 201
    body = resp.json()
    assert body["dataset_id"] == "ds1"
    assert body["stage"] == "setup"
    assert session_store.get(body["id"]) is not None


def test_list_runs_includes_created_run(client: TestClient, created_run: dict):
    resp = client.get("/runs")

    assert resp.status_code == 200
    assert created_run["id"] in {r["id"] for r in resp.json()}


def test_get_run_by_id(client: TestClient, created_run: dict):
    resp = client.get(f"/runs/{created_run['id']}")

    assert resp.status_code == 200
    assert resp.json()["id"] == created_run["id"]


def test_get_unknown_run_is_404(client: TestClient):
    assert client.get("/runs/does-not-exist").status_code == 404


def test_resume_rebuilds_context(client: TestClient, created_run: dict):
    session_store.drop(created_run["id"])  # simulate a process restart

    resp = client.post(f"/runs/{created_run['id']}/resume", json={"db_password": "secret"})

    assert resp.status_code == 200
    assert session_store.get(created_run["id"]) is not None


def test_resume_unknown_run_is_404(client: TestClient):
    resp = client.post("/runs/does-not-exist/resume", json={"db_password": "x"})
    assert resp.status_code == 404


def test_disconnect_drops_cached_context_but_keeps_run(client: TestClient, created_run: dict):
    resp = client.delete(f"/runs/{created_run['id']}/connection")

    assert resp.status_code == 204
    assert session_store.get(created_run["id"]) is None
    assert client.get(f"/runs/{created_run['id']}").status_code == 200


def test_operations_on_disconnected_run_require_resume(client: TestClient, created_run: dict):
    client.delete(f"/runs/{created_run['id']}/connection")

    resp = client.get(f"/runs/{created_run['id']}/questions")

    assert resp.status_code == 404
