"""Thin HTTP client for the FastAPI backend.

The Streamlit app is a pure client of the REST API from here on — no
``domain``/``service``/``persistence`` imports in ``application/web``. Every
method mirrors one endpoint; see ``docs/architecture.md`` §5 for the full
reference and ``application/api/routers`` for the source of truth.

Base URL: ``API_BASE_URL`` env var, default ``http://localhost:8000``.
"""

from __future__ import annotations

import os

import requests


class APIError(Exception):
    """Raised for any non-2xx response. Carries the API's ``detail`` message
    (or a generic one for connection failures) so the UI can show it as-is."""

    def __init__(self, message: str, status_code: int | None = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class APIClient:
    def __init__(self, base_url: str | None = None, timeout: float = 30.0):
        self.base_url = (base_url or os.getenv("API_BASE_URL", "http://localhost:8000")).rstrip("/")
        self.timeout = timeout
        self._session = requests.Session()

    def _request(self, method: str, path: str, **kwargs) -> dict | list | None:
        try:
            resp = self._session.request(
                method, f"{self.base_url}{path}", timeout=self.timeout, **kwargs
            )
        except requests.exceptions.ConnectionError as exc:
            raise APIError(
                f"Não foi possível conectar à API em {self.base_url}. "
                "Verifique se o servidor está no ar."
            ) from exc
        except requests.exceptions.Timeout as exc:
            raise APIError(f"A API não respondeu a tempo ({self.timeout}s).") from exc

        if not resp.ok:
            detail = resp.text
            try:
                detail = resp.json().get("detail", detail)
            except ValueError:
                pass
            raise APIError(str(detail), status_code=resp.status_code)

        if resp.status_code == 204 or not resp.content:
            return None
        return resp.json()

    def health(self) -> dict:
        return self._request("GET", "/health")

    # -- runs -----------------------------------------------------------

    def list_runs(self) -> list[dict]:
        return self._request("GET", "/runs")

    def get_run(self, run_id: str) -> dict:
        return self._request("GET", f"/runs/{run_id}")

    def create_run(
        self,
        *,
        dataset_id: str,
        ddl: str,
        documentation: str | None,
        db_host: str,
        db_port: int,
        db_name: str,
        db_user: str,
        db_password: str,
        sql_dialect: str = "postgres",
        label: str | None = None,
        agent_configuration_id: str | None = None,
    ) -> dict:
        return self._request(
            "POST",
            "/runs",
            json=dict(
                dataset_id=dataset_id,
                ddl=ddl,
                documentation=documentation,
                db_host=db_host,
                db_port=db_port,
                db_name=db_name,
                db_user=db_user,
                db_password=db_password,
                sql_dialect=sql_dialect,
                label=label,
                agent_configuration_id=agent_configuration_id,
            ),
        )

    def resume_run(self, run_id: str, *, db_password: str) -> dict:
        return self._request(
            "POST", f"/runs/{run_id}/resume", json={"db_password": db_password}
        )

    def set_run_stage(self, run_id: str, stage: str) -> dict:
        return self._request("PATCH", f"/runs/{run_id}/stage", json={"stage": stage})

    def disconnect_run(self, run_id: str) -> None:
        self._request("DELETE", f"/runs/{run_id}/connection")

    def preview_sql(self, run_id: str, sql: str, *, limit: int = 20) -> dict:
        return self._request(
            "POST", f"/runs/{run_id}/preview", json={"sql": sql, "limit": limit}
        )

    # -- questions --------------------------------------------------------

    def list_questions(self, run_id: str) -> list[dict]:
        return self._request("GET", f"/runs/{run_id}/questions")

    def update_question(self, run_id: str, question_id, **fields) -> dict:
        return self._request(
            "PATCH", f"/runs/{run_id}/questions/{question_id}", json=fields
        )

    def delete_question(self, run_id: str, question_id) -> None:
        self._request("DELETE", f"/runs/{run_id}/questions/{question_id}")

    # -- sqls -------------------------------------------------------------

    def list_sqls(self, run_id: str, *, include_rejected: bool = True) -> list[dict]:
        return self._request(
            "GET", f"/runs/{run_id}/sqls", params={"include_rejected": include_rejected}
        )

    def update_sql(self, run_id: str, sql_id: str, **fields) -> dict:
        return self._request("PATCH", f"/runs/{run_id}/sqls/{sql_id}", json=fields)

    def delete_sql(self, run_id: str, sql_id: str) -> None:
        self._request("DELETE", f"/runs/{run_id}/sqls/{sql_id}")

    # -- personas -----------------------------------------------------------

    def list_personas(self, run_id: str) -> list[dict]:
        return self._request("GET", f"/runs/{run_id}/personas")

    def save_personas(self, run_id: str, personas: list[dict]) -> list[dict]:
        return self._request(
            "PUT", f"/runs/{run_id}/personas", json={"personas": personas}
        )

    # -- jobs ---------------------------------------------------------------

    def start_sql_generation(
        self, run_id: str, *, num_queries: int | None = None,
        difficulties: dict | None = None, append: bool = False,
    ) -> dict:
        return self._request(
            "POST",
            f"/runs/{run_id}/jobs/sql-generation",
            json={"num_queries": num_queries, "difficulties": difficulties, "append": append},
        )

    def start_question_generation(
        self, run_id: str, *, personas: list[dict] | None = None,
        validate_sql_queries: bool = False,
    ) -> dict:
        return self._request(
            "POST",
            f"/runs/{run_id}/jobs/question-generation",
            json={"personas": personas, "validate_sql_queries": validate_sql_queries},
        )

    def start_paraphrase_generation(self, run_id: str, *, num_paraphrases: int) -> dict:
        return self._request(
            "POST",
            f"/runs/{run_id}/jobs/paraphrase-generation",
            json={"num_paraphrases": num_paraphrases},
        )

    def get_job(self, run_id: str, job_id: str) -> dict:
        return self._request("GET", f"/runs/{run_id}/jobs/{job_id}")

    def list_jobs(self, run_id: str) -> list[dict]:
        return self._request("GET", f"/runs/{run_id}/jobs")

    # -- export ---------------------------------------------------------------

    def export_benchmark(self, run_id: str, *, include_rejected: bool = False) -> list[dict]:
        return self._request(
            "GET", f"/runs/{run_id}/export", params={"include_rejected": include_rejected}
        )

    # -- agent configurations -----------------------------------------------

    def get_agent_catalog(self) -> dict:
        return self._request("GET", "/agent-config/catalog")

    def list_agent_configurations(self) -> list[dict]:
        return self._request("GET", "/agent-configurations")

    def get_agent_configuration(self, configuration_id: str) -> dict:
        return self._request("GET", f"/agent-configurations/{configuration_id}")

    def create_agent_configuration(
        self, name: str, description: str | None = None
    ) -> dict:
        return self._request(
            "POST",
            "/agent-configurations",
            json={"name": name, "description": description},
        )

    def duplicate_agent_configuration(self, configuration_id: str) -> dict:
        return self._request(
            "POST", f"/agent-configurations/{configuration_id}/duplicate"
        )

    def validate_agent_configuration(
        self, configuration_id: str, content: dict
    ) -> dict:
        return self._request(
            "POST",
            f"/agent-configurations/{configuration_id}/validate",
            json={"content": content},
        )

    def save_agent_configuration(self, configuration_id: str, content: dict) -> dict:
        return self._request(
            "PATCH",
            f"/agent-configurations/{configuration_id}",
            json={"content": content},
        )

    def get_run_agent_configuration(self, run_id: str) -> dict:
        return self._request("GET", f"/runs/{run_id}/agent-configuration")

    def apply_run_agent_configuration(self, run_id: str, configuration_id: str) -> dict:
        return self._request(
            "PUT",
            f"/runs/{run_id}/agent-configuration",
            json={"configuration_id": configuration_id},
        )
