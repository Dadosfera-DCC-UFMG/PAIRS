from uuid import uuid4

from benchmark_generator.domain.benchmark_export import build_benchmark_export
from benchmark_generator.domain.models import BenchmarkEntry, CurationStatus, Persona


def _entry(**overrides) -> BenchmarkEntry:
    fields = dict(
        dataset_id="ds",
        question="q?",
        difficulty="simple",
        query_patterns=[],
        tables=[],
    )
    fields.update(overrides)
    return BenchmarkEntry(**fields)


def test_maps_flat_shape_with_persona_and_uuid_id():
    persona = Persona(role="Analyst", description="d")
    entry = _entry(id=uuid4(), sql="SELECT 1", persona=persona)

    [record] = build_benchmark_export([entry])

    assert record == {
        "id": str(entry.id),
        "parent_id": None,
        "db_id": "ds",
        "question": "q?",
        "difficulty": "simple",
        "sql": "SELECT 1",
        "persona": "Analyst",
    }


def test_preserves_int_id_and_parent_link():
    parent = _entry(id=uuid4())
    child = _entry(id=7, parent_id=parent.id)

    records = build_benchmark_export([parent, child])

    assert records[1]["id"] == 7
    assert records[1]["parent_id"] == records[0]["id"]


def test_rejected_excluded_by_default():
    approved = _entry(status=CurationStatus.APPROVED)
    rejected = _entry(status=CurationStatus.REJECTED, status_reason="bad sql")

    records = build_benchmark_export([approved, rejected])

    assert len(records) == 1


def test_include_rejected_flag():
    approved = _entry(status=CurationStatus.APPROVED)
    rejected = _entry(status=CurationStatus.REJECTED)

    records = build_benchmark_export([approved, rejected], include_rejected=True)

    assert len(records) == 2


def test_persona_none_maps_to_null():
    entry = _entry(persona=None)
    [record] = build_benchmark_export([entry])
    assert record["persona"] is None


def test_empty_input_returns_empty_list():
    assert build_benchmark_export([]) == []
