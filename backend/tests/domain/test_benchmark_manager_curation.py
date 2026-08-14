"""Id-based addressing: curation must never rely on list position (see
domain/benchmark_manager.py's "ID-based addressing" section)."""

from uuid import uuid4

import pytest

from benchmark_generator.domain.benchmark_manager import BenchmarkManager
from benchmark_generator.domain.models import BenchmarkEntry, CurationStatus, DetailedSQL


def _question(**overrides) -> BenchmarkEntry:
    fields = dict(dataset_id="ds", question="q?", difficulty="simple", query_patterns=[], tables=[])
    fields.update(overrides)
    return BenchmarkEntry(**fields)


def _sql(**overrides) -> DetailedSQL:
    fields = dict(sql="SELECT 1", dialect="postgres", description="d", difficulty="simple",
                  tables=[], query_patterns=[])
    fields.update(overrides)
    return DetailedSQL(**fields)


class TestQuestionCurationById:
    def test_get_update_delete_round_trip(self, benchmark_manager: BenchmarkManager):
        q = _question()
        benchmark_manager.add_question(q)

        assert benchmark_manager.get_question_by_id(q.id) is q

        benchmark_manager.update_question_by_id(q.id, question="edited")
        assert benchmark_manager.get_question_by_id(q.id).question == "edited"

        benchmark_manager.delete_question_by_id(q.id)
        with pytest.raises(KeyError):
            benchmark_manager.get_question_by_id(q.id)

    def test_unaffected_by_position_shifts(self, benchmark_manager: BenchmarkManager):
        """Deleting one entry must not corrupt another mutation targeting an id."""
        a, b, c = _question(), _question(), _question()
        for q in (a, b, c):
            benchmark_manager.add_question(q)

        benchmark_manager.delete_question_by_id(a.id)  # shifts b, c left by one
        benchmark_manager.update_question_by_id(c.id, question="still c")

        assert benchmark_manager.get_question_by_id(c.id).question == "still c"
        assert benchmark_manager.get_question_by_id(b.id).question == "q?"

    def test_set_question_status_records_reason(self, benchmark_manager: BenchmarkManager):
        q = _question()
        benchmark_manager.add_question(q)

        benchmark_manager.set_question_status(q.id, CurationStatus.REJECTED, reason="bad")

        updated = benchmark_manager.get_question_by_id(q.id)
        assert updated.status is CurationStatus.REJECTED
        assert updated.status_reason == "bad"

    def test_unknown_id_raises_key_error(self, benchmark_manager: BenchmarkManager):
        with pytest.raises(KeyError):
            benchmark_manager.update_question_by_id(uuid4(), question="x")
        with pytest.raises(KeyError):
            benchmark_manager.delete_question_by_id(uuid4())
        with pytest.raises(KeyError):
            benchmark_manager.get_question_by_id(uuid4())

    def test_int_and_uuid_ids_coexist(self, benchmark_manager: BenchmarkManager):
        original = _question(id=uuid4())
        paraphrase = _question(id=1, parent_id=original.id)
        benchmark_manager.add_question(original)
        benchmark_manager.add_question(paraphrase)

        assert benchmark_manager.get_question_by_id(1) is paraphrase
        assert benchmark_manager.get_question_by_id(original.id) is original


class TestSQLCurationById:
    def test_get_update_delete_round_trip(self, benchmark_manager: BenchmarkManager, mock_validator):
        from tests.conftest import valid_result

        s = _sql()
        benchmark_manager._sql_queries.append(s)

        assert benchmark_manager.get_sql_query_by_id(s.id) is s

        mock_validator.validate.return_value = valid_result("SELECT 2")
        benchmark_manager.update_sql_query_by_id(s.id, sql="SELECT 2")
        assert benchmark_manager.get_sql_query_by_id(s.id).sql == "SELECT 2"

        benchmark_manager.delete_sql_query_by_id(s.id)
        with pytest.raises(KeyError):
            benchmark_manager.get_sql_query_by_id(s.id)

    def test_set_sql_status(self, benchmark_manager: BenchmarkManager):
        s = _sql()
        benchmark_manager._sql_queries.append(s)

        benchmark_manager.set_sql_status(s.id, CurationStatus.APPROVED)

        assert benchmark_manager.get_sql_query_by_id(s.id).status is CurationStatus.APPROVED

    def test_list_sql_queries_filters_rejected(self, benchmark_manager: BenchmarkManager):
        kept = _sql(status=CurationStatus.PENDING)
        dropped = _sql(status=CurationStatus.REJECTED)
        benchmark_manager._sql_queries.extend([kept, dropped])

        assert benchmark_manager.list_sql_queries(include_rejected=False) == [kept]
        assert len(benchmark_manager.list_sql_queries(include_rejected=True)) == 2

    def test_unknown_id_raises_key_error(self, benchmark_manager: BenchmarkManager):
        with pytest.raises(KeyError):
            benchmark_manager.update_sql_query_by_id("nope", description="x")
        with pytest.raises(KeyError):
            benchmark_manager.delete_sql_query_by_id("nope")
