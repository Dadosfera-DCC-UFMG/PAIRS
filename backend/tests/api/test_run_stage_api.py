from __future__ import annotations

from fastapi.testclient import TestClient


def test_set_stage_updates_run(client: TestClient, created_run: dict):
    run_id = created_run["id"]

    resp = client.patch(f"/runs/{run_id}/stage", json={"stage": "questions"})

    assert resp.status_code == 200
    assert resp.json()["stage"] == "questions"
    assert client.get(f"/runs/{run_id}").json()["stage"] == "questions"


def test_set_stage_unknown_run_is_404(client: TestClient):
    resp = client.patch("/runs/does-not-exist/stage", json={"stage": "setup"})
    assert resp.status_code == 404


def test_set_stage_invalid_value_is_422(client: TestClient, created_run: dict):
    resp = client.patch(f"/runs/{created_run['id']}/stage", json={"stage": "not-a-stage"})
    assert resp.status_code == 422
