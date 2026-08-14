"""generate_initial_sql_queries: rejected SQL must be kept (tagged), not
discarded — curation decisions stay auditable."""

from unittest.mock import MagicMock

from benchmark_generator.domain.benchmark_manager import BenchmarkManager
from benchmark_generator.domain.models import CurationStatus, Dataset, InitialSQL
from tests.conftest import invalid_result, valid_result


def _dataset() -> Dataset:
    return Dataset(id="ds", schema="CREATE TABLE t(x int);", documentation=None)


def test_valid_and_invalid_queries_both_kept_with_status(
    benchmark_manager: BenchmarkManager, mock_validator: MagicMock
):
    benchmark_manager._initial_sql_generator.generate.return_value = [
        InitialSQL(sql="SELECT 1", dialect="postgres", description="ok", difficulty="simple"),
        InitialSQL(sql="SELECT 2", dialect="postgres", description="bad", difficulty="simple"),
    ]
    mock_validator.validate.side_effect = [
        valid_result("SELECT 1"),
        invalid_result("SELECT 2", message="no rows"),
    ]

    benchmark_manager.generate_initial_sql_queries(
        dataset=_dataset(), difficulties={"simple": 2}
    )

    sqls = benchmark_manager.list_sql_queries(include_rejected=True)
    assert len(sqls) == 2
    by_sql = {s.sql: s for s in sqls}
    assert by_sql["SELECT 1"].status is CurationStatus.PENDING
    assert by_sql["SELECT 2"].status is CurationStatus.REJECTED
    assert by_sql["SELECT 2"].status_reason == "no rows"

    # filtered view used by downstream generation drops the rejected one
    assert [s.sql for s in benchmark_manager.list_sql_queries(include_rejected=False)] == ["SELECT 1"]


def test_append_false_replaces_existing_queries(
    benchmark_manager: BenchmarkManager, mock_validator: MagicMock
):
    from benchmark_generator.domain.models import DetailedSQL

    benchmark_manager._sql_queries.append(
        DetailedSQL(sql="OLD", dialect="postgres", description="d", difficulty="simple",
                    tables=[], query_patterns=[])
    )
    benchmark_manager._initial_sql_generator.generate.return_value = [
        InitialSQL(sql="NEW", dialect="postgres", description="d", difficulty="simple"),
    ]
    mock_validator.validate.return_value = valid_result("NEW")

    benchmark_manager.generate_initial_sql_queries(dataset=_dataset(), num_queries=1, append=False)

    assert [s.sql for s in benchmark_manager.list_sql_queries()] == ["NEW"]


def test_requires_exactly_one_of_num_queries_or_difficulties(benchmark_manager: BenchmarkManager):
    import pytest

    with pytest.raises(ValueError):
        benchmark_manager.generate_initial_sql_queries(dataset=_dataset())
    with pytest.raises(ValueError):
        benchmark_manager.generate_initial_sql_queries(
            dataset=_dataset(), num_queries=1, difficulties={"simple": 1}
        )


class TestParaphraseInheritsPersona:
    """Bug regression: a paraphrase must keep its parent's persona — losing
    it silently dropped the entry from persona-filtered views/exports."""

    def test_paraphrase_question_copies_parent_persona(
        self, benchmark_manager: BenchmarkManager, mock_validator: MagicMock
    ):
        from benchmark_generator.domain.models import BenchmarkEntry, Persona

        persona = Persona(role="Analyst", description="d")
        original = BenchmarkEntry(
            dataset_id="ds", question="q?", difficulty="simple",
            query_patterns=[], tables=[], sql="SELECT 1", persona=persona,
        )
        benchmark_manager.add_question(original)
        index = benchmark_manager.list_questions().index(original)

        benchmark_manager._paraphrase_generator.generate.return_value = [
            BenchmarkEntry(dataset_id="ds", question="q paraphrased", difficulty="simple",
                            query_patterns=[], tables=[], sql="SELECT 1"),
        ]
        benchmark_manager._sql_rewriter.generate.return_value = "SELECT 1"
        mock_validator.validate.return_value = valid_result("SELECT 1")

        [paraphrase] = benchmark_manager.paraphrase_question(index, num_paraphrases=1)

        assert paraphrase.persona == persona
        assert paraphrase.parent_id == original.id

    def test_paraphrase_of_question_without_persona_stays_none(
        self, benchmark_manager: BenchmarkManager, mock_validator: MagicMock
    ):
        from benchmark_generator.domain.models import BenchmarkEntry

        original = BenchmarkEntry(
            dataset_id="ds", question="q?", difficulty="simple",
            query_patterns=[], tables=[], sql="SELECT 1", persona=None,
        )
        benchmark_manager.add_question(original)
        index = benchmark_manager.list_questions().index(original)

        benchmark_manager._paraphrase_generator.generate.return_value = [
            BenchmarkEntry(dataset_id="ds", question="q paraphrased", difficulty="simple",
                            query_patterns=[], tables=[], sql="SELECT 1"),
        ]
        benchmark_manager._sql_rewriter.generate.return_value = "SELECT 1"
        mock_validator.validate.return_value = valid_result("SELECT 1")

        [paraphrase] = benchmark_manager.paraphrase_question(index, num_paraphrases=1)

        assert paraphrase.persona is None
