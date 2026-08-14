"""Round-trip and run-isolation tests for the SQLite repositories.

Every repository shares the same contract (load/save Protocol) as the JSON
ones it replaced (see persistence/factory.py); these tests pin that
contract plus the two behaviours that motivated the SQLite migration:
order preservation and per-run_id isolation (each run gets its own scoped
rows, sharing the same benchmark.db file).
"""

from __future__ import annotations

from uuid import uuid4

import pytest

from benchmark_generator.domain.models import BenchmarkEntry, CurationStatus, DetailedSQL, Persona
from benchmark_generator.domain.run import Run, RunSetup, RunStage
from benchmark_generator.persistence.sqlite import (
    SQLiteBenchmarkRepository,
    SQLiteDatabase,
    SQLitePersonaRepository,
    SQLiteRunRepository,
    SQLiteRunSetupRepository,
    SQLiteSQLRepository,
)


@pytest.fixture
def db(tmp_path) -> SQLiteDatabase:
    return SQLiteDatabase(tmp_path / "benchmark.db")


class TestSQLRepository:
    def test_round_trip_preserves_order_and_fields(self, db):
        repo = SQLiteSQLRepository(db, run_id="run-a")
        a = DetailedSQL(sql="SELECT 1", dialect="postgres", description="first",
                         difficulty="simple", tables=["t1"], query_patterns=["select"])
        b = DetailedSQL(sql="SELECT 2", dialect="postgres", description="second",
                         difficulty="hard", tables=["t2"], query_patterns=["join"],
                         status=CurationStatus.REJECTED, status_reason="no rows")
        repo.save([a, b])

        loaded = repo.load()

        assert [s.sql for s in loaded] == ["SELECT 1", "SELECT 2"]
        assert loaded[0].id == a.id
        assert loaded[1].status is CurationStatus.REJECTED
        assert loaded[1].status_reason == "no rows"
        assert loaded[1].tables == ["t2"]

    def test_save_replaces_prior_contents(self, db):
        repo = SQLiteSQLRepository(db, run_id="run-a")
        repo.save([DetailedSQL(sql="OLD", dialect="postgres", description="d",
                                difficulty="simple", tables=[], query_patterns=[])])
        repo.save([DetailedSQL(sql="NEW", dialect="postgres", description="d",
                                difficulty="simple", tables=[], query_patterns=[])])

        assert [s.sql for s in repo.load()] == ["NEW"]

    def test_runs_are_isolated(self, db):
        repo_a = SQLiteSQLRepository(db, run_id="run-a")
        repo_b = SQLiteSQLRepository(db, run_id="run-b")
        repo_a.save([DetailedSQL(sql="A", dialect="postgres", description="d",
                                  difficulty="simple", tables=[], query_patterns=[])])
        repo_b.save([DetailedSQL(sql="B", dialect="postgres", description="d",
                                  difficulty="simple", tables=[], query_patterns=[])])

        assert [s.sql for s in repo_a.load()] == ["A"]
        assert [s.sql for s in repo_b.load()] == ["B"]


class TestBenchmarkRepository:
    def test_round_trip_preserves_uuid_and_int_ids_and_parent_link(self, db):
        repo = SQLiteBenchmarkRepository(db, run_id="run-a")
        parent = BenchmarkEntry(id=uuid4(), dataset_id="ds", question="q1", difficulty="simple",
                                 query_patterns=[], tables=[], persona=Persona(role="A", description="d"))
        child = BenchmarkEntry(id=7, dataset_id="ds", question="q1 paraphrased", difficulty="simple",
                                query_patterns=[], tables=[], parent_id=parent.id)
        repo.save([parent, child])

        loaded = repo.load()

        assert loaded[0].id == parent.id
        assert isinstance(loaded[0].id, type(parent.id))
        assert loaded[1].id == 7
        assert loaded[1].parent_id == parent.id
        assert loaded[0].persona.role == "A"
        assert loaded[1].persona is None

    def test_status_and_reason_round_trip(self, db):
        repo = SQLiteBenchmarkRepository(db, run_id="run-a")
        entry = BenchmarkEntry(dataset_id="ds", question="q", difficulty="simple",
                                query_patterns=[], tables=[],
                                status=CurationStatus.REJECTED, status_reason="broke")
        repo.save([entry])

        [loaded] = repo.load()
        assert loaded.status is CurationStatus.REJECTED
        assert loaded.status_reason == "broke"


class TestPersonaRepository:
    def test_round_trip(self, db):
        repo = SQLitePersonaRepository(db, run_id="run-a")
        repo.save([Persona(role="Analyst", description="d1"), Persona(role="Manager", description="d2")])

        loaded = repo.load()

        assert [p.role for p in loaded] == ["Analyst", "Manager"]


class TestRunRepository:
    def test_create_and_get(self, db):
        repo = SQLiteRunRepository(db)
        run = repo.create("ds1", label="my run")

        fetched = repo.get(run.id)

        assert fetched == run
        assert fetched.stage is RunStage.SETUP

    def test_get_unknown_returns_none(self, db):
        assert SQLiteRunRepository(db).get("nope") is None

    def test_set_stage_persists(self, db):
        repo = SQLiteRunRepository(db)
        run = repo.create("ds1")

        repo.set_stage(run.id, RunStage.QUESTIONS)

        assert repo.get(run.id).stage is RunStage.QUESTIONS

    def test_list_returns_all_runs(self, db):
        repo = SQLiteRunRepository(db)
        r1 = repo.create("ds1")
        r2 = repo.create("ds2")

        ids = {r.id for r in repo.list()}
        assert {r1.id, r2.id} <= ids


class TestRunSetupRepository:
    def test_round_trip_excludes_password(self, db):
        repo = SQLiteRunSetupRepository(db)
        setup = RunSetup(
            run_id="run-a", dataset_id="ds1", ddl="CREATE TABLE t(x int);",
            documentation="docs", db_host="h", db_port=5432, db_name="d", db_user="u",
        )

        repo.save(setup)
        loaded = repo.get("run-a")

        assert loaded == setup
        assert not hasattr(loaded, "db_password")

    def test_save_upserts_by_run_id(self, db):
        repo = SQLiteRunSetupRepository(db)
        repo.save(RunSetup(run_id="run-a", dataset_id="ds1", ddl="v1"))
        repo.save(RunSetup(run_id="run-a", dataset_id="ds1", ddl="v2"))

        assert repo.get("run-a").ddl == "v2"

    def test_get_unknown_returns_none(self, db):
        assert SQLiteRunSetupRepository(db).get("nope") is None
