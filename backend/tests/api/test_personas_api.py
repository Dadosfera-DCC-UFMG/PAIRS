from __future__ import annotations

from fastapi.testclient import TestClient


def test_list_personas_empty_by_default(client: TestClient, created_run: dict):
    resp = client.get(f"/runs/{created_run['id']}/personas")
    assert resp.status_code == 200
    assert resp.json() == []


def test_save_and_list_personas(client: TestClient, created_run: dict):
    run_id = created_run["id"]
    body = {"personas": [{"role": "Analyst", "description": "d1"}, {"role": "Manager", "description": "d2"}]}

    resp = client.put(f"/runs/{run_id}/personas", json=body)
    assert resp.status_code == 200
    assert [p["role"] for p in resp.json()] == ["Analyst", "Manager"]

    listed = client.get(f"/runs/{run_id}/personas").json()
    assert [p["role"] for p in listed] == ["Analyst", "Manager"]


def test_save_replaces_prior_personas(client: TestClient, created_run: dict):
    run_id = created_run["id"]
    client.put(f"/runs/{run_id}/personas", json={"personas": [{"role": "A", "description": "d"}]})

    client.put(f"/runs/{run_id}/personas", json={"personas": [{"role": "B", "description": "d"}]})

    assert [p["role"] for p in client.get(f"/runs/{run_id}/personas").json()] == ["B"]


def test_personas_available_to_question_generation_job_without_explicit_list(
    client: TestClient, created_run: dict
):
    import time
    from benchmark_generator.application.api.session_store import session_store
    from benchmark_generator.domain.models import DetailedSQL

    run_id = created_run["id"]
    client.put(f"/runs/{run_id}/personas", json={"personas": [{"role": "Analyst", "description": "d"}]})
    ctx = session_store.get(run_id)
    ctx.manager._sql_queries.append(DetailedSQL(
        sql="SELECT 1", dialect="postgres", description="d", difficulty="simple",
        tables=[], query_patterns=[],
    ))
    ctx.manager._question_by_persona_generator.generate = lambda generated_sql, personas: [
        __import__("benchmark_generator.domain.models", fromlist=["BenchmarkEntry"]).BenchmarkEntry(
            dataset_id="ds1", question="q?", difficulty="simple",
            query_patterns=[], tables=[], sql="SELECT 1", persona=personas[0],
        )
    ]

    resp = client.post(f"/runs/{run_id}/jobs/question-generation", json={})
    assert resp.status_code == 202

    job_id = resp.json()["id"]
    for _ in range(100):
        body = client.get(f"/runs/{run_id}/jobs/{job_id}").json()
        if body["status"] in ("succeeded", "failed"):
            break
        time.sleep(0.02)
    assert body["status"] == "succeeded"
