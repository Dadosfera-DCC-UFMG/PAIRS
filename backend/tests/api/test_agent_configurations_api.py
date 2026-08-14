from __future__ import annotations

from copy import deepcopy

from fastapi.testclient import TestClient

from benchmark_generator.application.api.jobs import Job, JobStatus, job_store


def test_bootstraps_default_configuration(client: TestClient):
    response = client.get("/agent-configurations")

    assert response.status_code == 200
    configurations = response.json()
    assert len(configurations) == 1
    assert configurations[0]["name"] == "Padrão"
    assert configurations[0]["is_default"] is True
    assert configurations[0]["content"]["model_profiles"]


def test_catalog_exposes_safe_credential_status_only(client: TestClient):
    catalog = client.get("/agent-config/catalog").json()

    assert {item["id"] for item in catalog["providers"]} == {
        "openai",
        "groq",
        "ollama",
    }
    serialized = str(catalog)
    assert "API_KEY" not in serialized
    assert all(set(item) == {"ref", "provider", "status", "source"}
               for item in catalog["credentials"])


def test_create_copies_the_default_content(client: TestClient):
    default = client.get("/agent-configurations").json()[0]

    created = client.post(
        "/agent-configurations",
        json={"name": "Alta qualidade", "description": "Modelos fortes"},
    )

    assert created.status_code == 201, created.text
    body = created.json()
    assert body["name"] == "Alta qualidade"
    assert body["is_default"] is False
    assert body["content"] == default["content"]


def test_edit_overwrites_content_in_place(client: TestClient):
    config = client.get("/agent-configurations").json()[0]
    content = deepcopy(config["content"])
    content["model_profiles"]["default"]["model"] = "another-model"

    validation = client.post(
        f"/agent-configurations/{config['id']}/validate",
        json={"content": content},
    )
    assert validation.status_code == 200
    assert validation.json()["valid"] is True

    saved = client.patch(
        f"/agent-configurations/{config['id']}",
        json={"content": content},
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["content"]["model_profiles"]["default"]["model"] == "another-model"

    # No history is kept: reading it back gives exactly what was written.
    reread = client.get(f"/agent-configurations/{config['id']}").json()
    assert reread["content"] == saved.json()["content"]


def test_edit_rejects_invalid_content(client: TestClient):
    config = client.get("/agent-configurations").json()[0]
    content = deepcopy(config["content"])
    content["model_profiles"]["default"]["provider"] = "nonexistent"

    response = client.patch(
        f"/agent-configurations/{config['id']}",
        json={"content": content},
    )

    assert response.status_code == 422
    assert response.json()["detail"]["valid"] is False


def test_default_configuration_cannot_be_archived(client: TestClient):
    config = client.get("/agent-configurations").json()[0]

    response = client.delete(f"/agent-configurations/{config['id']}")

    assert response.status_code == 409
    assert "padrão" in response.json()["detail"]


def test_validation_reports_effective_default_credential_status(
    client: TestClient, monkeypatch
):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    config = client.get("/agent-configurations").json()[0]
    content = deepcopy(config["content"])
    content["model_profiles"]["default"]["credential_ref"] = None

    validation = client.post(
        f"/agent-configurations/{config['id']}/validate",
        json={"content": content},
    ).json()

    assert validation["valid"] is True
    assert any(item["code"] == "credential_missing" for item in validation["warnings"])


def test_run_reads_the_configuration_live(client: TestClient, created_run: dict):
    """Without snapshots, editing a configuration reaches the runs using it."""
    run_id = created_run["id"]
    initial = client.get(f"/runs/{run_id}/agent-configuration").json()
    content = deepcopy(initial["content"])
    content["model_profiles"]["default"]["model"] = "new-model"

    client.patch(
        f"/agent-configurations/{initial['id']}",
        json={"content": content},
    )

    current = client.get(f"/runs/{run_id}/agent-configuration").json()
    assert current["content"]["model_profiles"]["default"]["model"] == "new-model"


def test_run_can_switch_configuration(client: TestClient, created_run: dict):
    run_id = created_run["id"]
    other = client.post("/agent-configurations", json={"name": "Outra"}).json()

    applied = client.put(
        f"/runs/{run_id}/agent-configuration",
        json={"configuration_id": other["id"]},
    )

    assert applied.status_code == 200, applied.text
    assert applied.json()["id"] == other["id"]


def test_cannot_apply_configuration_while_job_is_active(
    client: TestClient, created_run: dict
):
    run_id = created_run["id"]
    current = client.get(f"/runs/{run_id}/agent-configuration").json()
    job = Job(run_id=run_id, kind="sql_generation", status=JobStatus.RUNNING)
    job_store._jobs[job.id] = job

    response = client.put(
        f"/runs/{run_id}/agent-configuration",
        json={"configuration_id": current["id"]},
    )

    assert response.status_code == 409
    assert "geração em execução" in response.json()["detail"]
