"""Background-job endpoints: a job starts on a thread and is polled to
completion (see application/api/jobs.py)."""

from __future__ import annotations

import threading
import time

from fastapi.testclient import TestClient

from benchmark_generator.application.api.session_store import session_store
from benchmark_generator.application.api.jobs import JobPhase, JobStore
from benchmark_generator.domain.models import BenchmarkEntry, DetailedSQL, InitialSQL, Persona
from tests.conftest import valid_result


def _poll(client: TestClient, run_id: str, job_id: str, timeout: float = 2.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        body = client.get(f"/runs/{run_id}/jobs/{job_id}").json()
        if body["status"] in ("succeeded", "failed"):
            return body
        time.sleep(0.02)
    raise AssertionError("job did not finish in time")


class TestSQLGenerationJob:
    def test_generates_and_persists_sql(self, client: TestClient, created_run: dict):
        run_id = created_run["id"]
        ctx = session_store.get(run_id)
        ctx.manager._initial_sql_generator.generate = lambda **_: [
            InitialSQL(sql="SELECT 1", dialect="postgres", description="d", difficulty="simple"),
        ]
        ctx.manager._sql_validator.validate = lambda sql: valid_result(sql)

        resp = client.post(f"/runs/{run_id}/jobs/sql-generation", json={"num_queries": 1})
        assert resp.status_code == 202

        job = _poll(client, run_id, resp.json()["id"])
        assert job["status"] == "succeeded"
        assert job["phase"] == "completed"
        assert job["result"]["generated"] == 1
        assert len(client.get(f"/runs/{run_id}/sqls").json()) == 1

    def test_append_result_counts_only_the_new_batch(self, client: TestClient, created_run: dict):
        run_id = created_run["id"]
        ctx = session_store.get(run_id)
        ctx.manager._initial_sql_generator.generate = lambda **_: [
            InitialSQL(sql="SELECT 1", dialect="postgres", description="d", difficulty="simple"),
        ]
        ctx.manager._sql_validator.validate = lambda sql: valid_result(sql)

        first = client.post(
            f"/runs/{run_id}/jobs/sql-generation",
            json={"num_queries": 1, "append": False},
        )
        _poll(client, run_id, first.json()["id"])

        second = client.post(
            f"/runs/{run_id}/jobs/sql-generation",
            json={"num_queries": 1, "append": True},
        )
        second_job = _poll(client, run_id, second.json()["id"])

        assert second_job["result"]["generated"] == 1
        assert second_job["result"]["approved"] == 1
        assert len(client.get(f"/runs/{run_id}/sqls").json()) == 2

    def test_requires_num_queries_or_difficulties(self, client: TestClient, created_run: dict):
        resp = client.post(f"/runs/{created_run['id']}/jobs/sql-generation", json={})
        assert resp.status_code == 422


class TestQuestionGenerationJob:
    def test_generates_from_approved_sql_with_explicit_personas(
        self, client: TestClient, created_run: dict
    ):
        run_id = created_run["id"]
        ctx = session_store.get(run_id)
        ctx.manager._sql_queries.append(DetailedSQL(
            sql="SELECT 1", dialect="postgres", description="d", difficulty="simple",
            tables=[], query_patterns=[],
        ))
        ctx.manager._question_by_persona_generator.generate = lambda generated_sql, personas: [
            BenchmarkEntry(dataset_id="ds1", question="q?", difficulty="simple",
                            query_patterns=[], tables=[], sql="SELECT 1", persona=personas[0]),
        ]

        resp = client.post(
            f"/runs/{run_id}/jobs/question-generation",
            json={"personas": [{"role": "Analyst", "description": "d"}]},
        )
        assert resp.status_code == 202

        job = _poll(client, run_id, resp.json()["id"])
        assert job["status"] == "succeeded"
        assert job["phase"] == "completed"
        assert job["result"]["generated"] == 1
        assert len(client.get(f"/runs/{run_id}/questions").json()) == 1

    def test_requires_approved_sql(self, client: TestClient, created_run: dict):
        resp = client.post(
            f"/runs/{created_run['id']}/jobs/question-generation",
            json={"personas": [{"role": "A", "description": "d"}]},
        )
        assert resp.status_code == 422

    def test_requires_personas_when_none_persisted(self, client: TestClient, created_run: dict):
        run_id = created_run["id"]
        ctx = session_store.get(run_id)
        ctx.manager._sql_queries.append(DetailedSQL(
            sql="SELECT 1", dialect="postgres", description="d", difficulty="simple",
            tables=[], query_patterns=[],
        ))

        resp = client.post(f"/runs/{run_id}/jobs/question-generation", json={})
        assert resp.status_code == 422


class TestParaphraseGenerationJob:
    def test_paraphrases_originals_and_reports_progress(
        self, client: TestClient, created_run: dict
    ):
        run_id = created_run["id"]
        ctx = session_store.get(run_id)
        original = BenchmarkEntry(dataset_id="ds1", question="q?", difficulty="simple",
                                   query_patterns=[], tables=[], sql="SELECT 1")
        ctx.manager.add_question(original)
        ctx.manager._paraphrase_generator.generate = lambda entry, *, num_paraphrases: [
            BenchmarkEntry(id=i + 1, dataset_id=entry.dataset_id, question=f"p{i}",
                            difficulty=entry.difficulty, query_patterns=[], tables=[],
                            sql=entry.sql, parent_id=entry.id)
            for i in range(num_paraphrases)
        ]

        resp = client.post(f"/runs/{run_id}/jobs/paraphrase-generation", json={"num_paraphrases": 2})
        assert resp.status_code == 202

        job = _poll(client, run_id, resp.json()["id"])
        assert job["status"] == "succeeded"
        assert job["phase"] == "completed"
        assert job["result"]["generated"] == 2
        assert job["progress_done"] == job["progress_total"] == 1
        assert len(client.get(f"/runs/{run_id}/questions").json()) == 3  # original + 2

    def test_requires_existing_questions(self, client: TestClient, created_run: dict):
        resp = client.post(
            f"/runs/{created_run['id']}/jobs/paraphrase-generation", json={"num_paraphrases": 2}
        )
        assert resp.status_code == 422


def test_list_jobs_for_run(client: TestClient, created_run: dict):
    run_id = created_run["id"]
    ctx = session_store.get(run_id)
    ctx.manager._sql_queries.append(DetailedSQL(
        sql="SELECT 1", dialect="postgres", description="d", difficulty="simple",
        tables=[], query_patterns=[],
    ))
    ctx.manager._question_by_persona_generator.generate = lambda **_: []
    resp = client.post(
        f"/runs/{run_id}/jobs/question-generation",
        json={"personas": [{"role": "A", "description": "d"}]},
    )
    job_id = resp.json()["id"]
    _poll(client, run_id, job_id)

    jobs = client.get(f"/runs/{run_id}/jobs").json()

    assert any(j["id"] == job_id for j in jobs)


def test_get_unknown_job_is_404(client: TestClient, created_run: dict):
    resp = client.get(f"/runs/{created_run['id']}/jobs/does-not-exist")
    assert resp.status_code == 404


def test_job_store_reports_real_phase_and_unit_progress():
    store = JobStore()
    started = threading.Event()
    release = threading.Event()

    def run(job):
        store.report_phase(job, JobPhase.GENERATING)
        started.set()
        release.wait(timeout=2)
        return {"generated": 2}

    job = store.submit("run-phase", "sql_generation", run)
    assert started.wait(timeout=1)
    assert job.phase is JobPhase.GENERATING

    store.report_progress(job, 1, 2, phase=JobPhase.VALIDATING)
    assert job.progress_done == 1
    assert job.progress_total == 2
    assert job.phase is JobPhase.VALIDATING

    release.set()


class TestConcurrencyGuard:
    """Two generations on one run race on the same collections and the loser's
    work is silently dropped, so the second start is refused."""

    def test_second_start_is_409_and_names_the_running_job(
        self, client: TestClient, created_run: dict
    ):
        run_id = created_run["id"]
        ctx = session_store.get(run_id)

        release = threading.Event()

        def _slow_generate(**_):
            release.wait(timeout=2)
            return []

        ctx.manager._initial_sql_generator.generate = _slow_generate

        first = client.post(f"/runs/{run_id}/jobs/sql-generation", json={"num_queries": 1})
        assert first.status_code == 202

        second = client.post(f"/runs/{run_id}/jobs/sql-generation", json={"num_queries": 1})

        assert second.status_code == 409
        detail = second.json()["detail"]
        # The id lets the client attach to the running job instead of failing.
        assert detail["job_id"] == first.json()["id"]
        assert detail["kind"] == "sql_generation"

        release.set()
        _poll(client, run_id, first.json()["id"])

    def test_guard_spans_kinds(self, client: TestClient, created_run: dict):
        run_id = created_run["id"]
        ctx = session_store.get(run_id)
        ctx.manager._sql_queries.append(DetailedSQL(
            sql="SELECT 1", dialect="postgres", description="d", difficulty="simple",
            tables=[], query_patterns=[],
        ))

        release = threading.Event()
        ctx.manager._initial_sql_generator.generate = lambda **_: release.wait(timeout=2) or []

        first = client.post(f"/runs/{run_id}/jobs/sql-generation", json={"num_queries": 1})
        assert first.status_code == 202

        blocked = client.post(
            f"/runs/{run_id}/jobs/question-generation",
            json={"personas": [{"role": "A", "description": "d"}]},
        )

        assert blocked.status_code == 409

        release.set()
        _poll(client, run_id, first.json()["id"])

    def test_a_finished_job_does_not_block(self, client: TestClient, created_run: dict):
        run_id = created_run["id"]
        ctx = session_store.get(run_id)
        ctx.manager._initial_sql_generator.generate = lambda **_: []

        first = client.post(f"/runs/{run_id}/jobs/sql-generation", json={"num_queries": 1})
        _poll(client, run_id, first.json()["id"])

        again = client.post(f"/runs/{run_id}/jobs/sql-generation", json={"num_queries": 1})

        assert again.status_code == 202
