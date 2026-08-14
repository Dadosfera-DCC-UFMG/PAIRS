from __future__ import annotations

from uuid import uuid4

from fastapi.testclient import TestClient

from benchmark_generator.application.api.session_store import session_store
from benchmark_generator.domain.models import BenchmarkEntry, CurationStatus, DetailedSQL
from tests.conftest import invalid_result, valid_result


def _seed_question(run_id: str, **overrides) -> BenchmarkEntry:
    ctx = session_store.get(run_id)
    fields = dict(dataset_id="ds1", question="q?", difficulty="simple",
                  query_patterns=[], tables=[], sql="SELECT 1")
    fields.update(overrides)
    entry = BenchmarkEntry(**fields)
    ctx.manager.add_question(entry)
    ctx.manager.save_questions(ctx.benchmark_repo)
    return entry


def _seed_sql(run_id: str, **overrides) -> DetailedSQL:
    ctx = session_store.get(run_id)
    fields = dict(sql="SELECT 1", dialect="postgres", description="d",
                  difficulty="simple", tables=[], query_patterns=[])
    fields.update(overrides)
    entry = DetailedSQL(**fields)
    ctx.manager._sql_queries.append(entry)
    ctx.manager.save_sql_queries(ctx.sql_repo)
    return entry


class TestQuestions:
    def test_list_questions(self, client: TestClient, created_run: dict):
        run_id = created_run["id"]
        _seed_question(run_id)

        resp = client.get(f"/runs/{run_id}/questions")

        assert resp.status_code == 200
        assert len(resp.json()) == 1

    def test_patch_without_sql_change_updates_field_only(self, client: TestClient, created_run: dict):
        run_id = created_run["id"]
        q = _seed_question(run_id)

        resp = client.patch(f"/runs/{run_id}/questions/{q.id}", json={"question": "edited"})

        assert resp.status_code == 200
        body = resp.json()
        assert body["question"] == "edited"
        assert body["sql"] == "SELECT 1"

    def test_patch_with_sql_change_revalidates_and_approves(
        self, client: TestClient, created_run: dict, monkeypatch
    ):
        run_id = created_run["id"]
        q = _seed_question(run_id, sql="SELECT 1")
        ctx = session_store.get(run_id)
        monkeypatch.setattr(
            ctx.manager, "_sql_validator",
            type("V", (), {"validate": staticmethod(lambda sql: valid_result(sql))})(),
        )

        resp = client.patch(f"/runs/{run_id}/questions/{q.id}", json={"sql": "SELECT 2"})

        assert resp.status_code == 200
        body = resp.json()
        assert body["sql"] == "SELECT 2"
        assert body["status"] == "approved"

    def test_patch_with_broken_sql_saves_and_reports_rejected(
        self, client: TestClient, created_run: dict, monkeypatch
    ):
        run_id = created_run["id"]
        q = _seed_question(run_id, sql="SELECT 1")
        ctx = session_store.get(run_id)
        monkeypatch.setattr(
            ctx.manager, "_sql_validator",
            type("V", (), {"validate": staticmethod(lambda sql: invalid_result(sql, "no rows"))})(),
        )

        resp = client.patch(f"/runs/{run_id}/questions/{q.id}", json={"sql": "SELECT broken"})

        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] == "rejected"
        assert body["status_reason"] == "no rows"
        assert body["sql"] == "SELECT broken"  # not silently discarded

    def test_patch_unknown_question_is_404(self, client: TestClient, created_run: dict):
        resp = client.patch(f"/runs/{created_run['id']}/questions/{uuid4()}", json={"question": "x"})
        assert resp.status_code == 404

    def test_patch_malformed_id_is_422(self, client: TestClient, created_run: dict):
        resp = client.patch(f"/runs/{created_run['id']}/questions/not-an-id", json={"question": "x"})
        assert resp.status_code == 422

    def test_delete_question(self, client: TestClient, created_run: dict):
        run_id = created_run["id"]
        q = _seed_question(run_id)

        resp = client.delete(f"/runs/{run_id}/questions/{q.id}")

        assert resp.status_code == 204
        assert client.get(f"/runs/{run_id}/questions").json() == []


class TestSQLs:
    def test_list_excludes_rejected_by_default_via_manager_filter(
        self, client: TestClient, created_run: dict
    ):
        run_id = created_run["id"]
        _seed_sql(run_id, status=CurationStatus.PENDING)
        _seed_sql(run_id, status=CurationStatus.REJECTED)

        resp = client.get(f"/runs/{run_id}/sqls?include_rejected=false")

        assert resp.status_code == 200
        assert len(resp.json()) == 1

    def test_patch_sql(self, client: TestClient, created_run: dict, monkeypatch):
        run_id = created_run["id"]
        s = _seed_sql(run_id)
        ctx = session_store.get(run_id)
        monkeypatch.setattr(
            ctx.manager, "_sql_validator",
            type("V", (), {"validate": staticmethod(lambda sql: valid_result(sql))})(),
        )

        resp = client.patch(f"/runs/{run_id}/sqls/{s.id}", json={"description": "new desc"})

        assert resp.status_code == 200
        assert resp.json()["description"] == "new desc"

    def test_patch_with_sql_change_revalidates_and_approves(
        self, client: TestClient, created_run: dict, monkeypatch
    ):
        run_id = created_run["id"]
        s = _seed_sql(run_id, sql="SELECT 1")
        ctx = session_store.get(run_id)
        monkeypatch.setattr(
            ctx.manager, "_sql_validator",
            type("V", (), {"validate": staticmethod(lambda sql: valid_result(sql))})(),
        )

        resp = client.patch(f"/runs/{run_id}/sqls/{s.id}", json={"sql": "SELECT 2"})

        assert resp.status_code == 200
        body = resp.json()
        assert body["sql"] == "SELECT 2"
        assert body["status"] == "approved"

    def test_patch_with_broken_sql_saves_and_reports_rejected(
        self, client: TestClient, created_run: dict, monkeypatch
    ):
        """Bug regression: editing a rejected SQL and re-saving it must flip
        its status — previously it silently stayed REJECTED forever."""
        run_id = created_run["id"]
        s = _seed_sql(run_id, sql="SELECT bad", status=CurationStatus.REJECTED,
                       status_reason="no rows")
        ctx = session_store.get(run_id)
        monkeypatch.setattr(
            ctx.manager, "_sql_validator",
            type("V", (), {"validate": staticmethod(lambda sql: valid_result(sql))})(),
        )

        resp = client.patch(f"/runs/{run_id}/sqls/{s.id}", json={"sql": "SELECT 1"})

        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] == "approved"
        assert body["status_reason"] is None

    def test_patch_unknown_sql_is_404(self, client: TestClient, created_run: dict):
        resp = client.patch(f"/runs/{created_run['id']}/sqls/nope", json={"description": "x"})
        assert resp.status_code == 404

    def test_delete_sql(self, client: TestClient, created_run: dict):
        run_id = created_run["id"]
        s = _seed_sql(run_id)

        resp = client.delete(f"/runs/{run_id}/sqls/{s.id}")

        assert resp.status_code == 204
        assert client.get(f"/runs/{run_id}/sqls").json() == []
