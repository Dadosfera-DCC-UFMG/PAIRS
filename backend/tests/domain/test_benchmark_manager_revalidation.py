"""SQL-edit-triggers-revalidation invariant (see docs/architecture.md §6.3):
editing an entry's SQL must always be re-checked, and curation status must
always follow the outcome, never keep a stale verdict."""

import pytest

from benchmark_generator.domain.benchmark_manager import BenchmarkManager
from benchmark_generator.domain.exceptions import SQLValidationError
from benchmark_generator.domain.models import BenchmarkEntry, CurationStatus, ValidationStatus
from tests.conftest import invalid_result, valid_result


def _question(**overrides) -> BenchmarkEntry:
    fields = dict(dataset_id="ds", question="q?", difficulty="simple", query_patterns=[],
                  tables=[], sql="SELECT 1")
    fields.update(overrides)
    return BenchmarkEntry(**fields)


class TestUpdateQuestionEnforcesValidByDefault:
    def test_valid_sql_is_stored(self, benchmark_manager: BenchmarkManager, mock_validator):
        q = _question()
        benchmark_manager.add_question(q)
        mock_validator.validate.return_value = valid_result("SELECT 2")

        benchmark_manager.update_question_by_id(q.id, sql="SELECT 2")

        assert benchmark_manager.get_question_by_id(q.id).sql == "SELECT 2"

    def test_invalid_sql_raises_and_leaves_entry_untouched(
        self, benchmark_manager: BenchmarkManager, mock_validator
    ):
        q = _question(sql="SELECT 1")
        benchmark_manager.add_question(q)
        mock_validator.validate.return_value = invalid_result("SELECT broken")

        with pytest.raises(SQLValidationError):
            benchmark_manager.update_question_by_id(q.id, sql="SELECT broken")

        assert benchmark_manager.get_question_by_id(q.id).sql == "SELECT 1"

    def test_enforce_valid_false_stores_sql_without_checking(
        self, benchmark_manager: BenchmarkManager, mock_validator
    ):
        q = _question(sql="SELECT 1")
        benchmark_manager.add_question(q)

        benchmark_manager.update_question_by_id(q.id, sql="SELECT broken", enforce_valid=False)

        assert benchmark_manager.get_question_by_id(q.id).sql == "SELECT broken"
        mock_validator.validate.assert_not_called()


class TestRevalidateQuestion:
    def test_valid_sql_approves_and_keeps_validators_final_query(
        self, benchmark_manager: BenchmarkManager, mock_validator
    ):
        q = _question(sql="SELECT 1")
        benchmark_manager.add_question(q)
        mock_validator.validate.return_value = valid_result("SELECT 1", final="SELECT 1 -- corrected")

        result = benchmark_manager.revalidate_question(q.id)

        updated = benchmark_manager.get_question_by_id(q.id)
        assert result.is_valid
        assert updated.status is CurationStatus.APPROVED
        assert updated.status_reason is None
        assert updated.sql == "SELECT 1 -- corrected"

    def test_broken_sql_rejects_with_reason_and_keeps_sql(
        self, benchmark_manager: BenchmarkManager, mock_validator
    ):
        q = _question(sql="SELECT x")
        benchmark_manager.add_question(q)
        mock_validator.validate.return_value = invalid_result(
            "SELECT x", message="no rows", status=ValidationStatus.DISCARDED_NO_ROWS
        )

        result = benchmark_manager.revalidate_question(q.id)

        updated = benchmark_manager.get_question_by_id(q.id)
        assert not result.is_valid
        assert updated.status is CurationStatus.REJECTED
        assert updated.status_reason == "no rows"
        assert updated.sql == "SELECT x"  # rejected SQL is never discarded, just flagged

    def test_no_sql_goes_pending_without_calling_validator(
        self, benchmark_manager: BenchmarkManager, mock_validator
    ):
        q = _question(sql=None)
        benchmark_manager.add_question(q)

        result = benchmark_manager.revalidate_question(q.id)

        assert result is None
        assert benchmark_manager.get_question_by_id(q.id).status is CurationStatus.PENDING
        mock_validator.validate.assert_not_called()

    def test_can_flip_from_rejected_back_to_approved(
        self, benchmark_manager: BenchmarkManager, mock_validator
    ):
        q = _question(sql="SELECT x")
        benchmark_manager.add_question(q)
        mock_validator.validate.return_value = invalid_result("SELECT x")
        benchmark_manager.revalidate_question(q.id)
        assert benchmark_manager.get_question_by_id(q.id).status is CurationStatus.REJECTED

        mock_validator.validate.return_value = valid_result("SELECT x")
        benchmark_manager.revalidate_question(q.id)

        updated = benchmark_manager.get_question_by_id(q.id)
        assert updated.status is CurationStatus.APPROVED
        assert updated.status_reason is None

    def test_unknown_id_raises_key_error(self, benchmark_manager: BenchmarkManager):
        import uuid
        with pytest.raises(KeyError):
            benchmark_manager.revalidate_question(uuid.uuid4())


def _sql(**overrides):
    from benchmark_generator.domain.models import DetailedSQL
    fields = dict(sql="SELECT 1", dialect="postgres", description="d",
                  difficulty="simple", tables=[], query_patterns=[])
    fields.update(overrides)
    return DetailedSQL(**fields)


class TestUpdateSQLQueryEnforcesValidByDefault:
    def test_invalid_sql_raises_and_leaves_entry_untouched(
        self, benchmark_manager: BenchmarkManager, mock_validator
    ):
        s = _sql(sql="SELECT 1")
        benchmark_manager._sql_queries.append(s)
        mock_validator.validate.return_value = invalid_result("SELECT broken")

        with pytest.raises(SQLValidationError):
            benchmark_manager.update_sql_query_by_id(s.id, sql="SELECT broken")

        assert benchmark_manager.get_sql_query_by_id(s.id).sql == "SELECT 1"

    def test_enforce_valid_false_stores_sql_without_checking(
        self, benchmark_manager: BenchmarkManager, mock_validator
    ):
        s = _sql(sql="SELECT 1")
        benchmark_manager._sql_queries.append(s)

        benchmark_manager.update_sql_query_by_id(s.id, sql="SELECT broken", enforce_valid=False)

        assert benchmark_manager.get_sql_query_by_id(s.id).sql == "SELECT broken"
        mock_validator.validate.assert_not_called()


class TestRevalidateSQLQuery:
    """Bug regression: editing a rejected SQL and re-saving/re-running it must
    flip its curation status — it must never stay REJECTED forever."""

    def test_fixing_a_rejected_query_approves_it(
        self, benchmark_manager: BenchmarkManager, mock_validator
    ):
        s = _sql(sql="SELECT x", status=CurationStatus.REJECTED, status_reason="no rows")
        benchmark_manager._sql_queries.append(s)
        benchmark_manager.update_sql_query_by_id(s.id, sql="SELECT 1", enforce_valid=False)
        mock_validator.validate.return_value = valid_result("SELECT 1", final="SELECT 1 -- ok")

        result = benchmark_manager.revalidate_sql_query(s.id)

        updated = benchmark_manager.get_sql_query_by_id(s.id)
        assert result.is_valid
        assert updated.status is CurationStatus.APPROVED
        assert updated.status_reason is None
        assert updated.sql == "SELECT 1 -- ok"

    def test_breaking_a_valid_query_rejects_it_with_reason(
        self, benchmark_manager: BenchmarkManager, mock_validator
    ):
        s = _sql(sql="SELECT 1", status=CurationStatus.APPROVED)
        benchmark_manager._sql_queries.append(s)
        benchmark_manager.update_sql_query_by_id(s.id, sql="SELECT x", enforce_valid=False)
        mock_validator.validate.return_value = invalid_result("SELECT x", message="no rows")

        result = benchmark_manager.revalidate_sql_query(s.id)

        updated = benchmark_manager.get_sql_query_by_id(s.id)
        assert not result.is_valid
        assert updated.status is CurationStatus.REJECTED
        assert updated.status_reason == "no rows"
        assert updated.sql == "SELECT x"

    def test_unknown_id_raises_key_error(self, benchmark_manager: BenchmarkManager):
        with pytest.raises(KeyError):
            benchmark_manager.revalidate_sql_query("nope")
