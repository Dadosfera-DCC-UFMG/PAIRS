from uuid import UUID, uuid4

from benchmark_generator.domain.models import (
    parse_benchmark_identifier,
    serialize_benchmark_identifier,
)


def test_serialize_preserves_int():
    assert serialize_benchmark_identifier(7) == 7


def test_serialize_stringifies_uuid():
    u = uuid4()
    assert serialize_benchmark_identifier(u) == str(u)


def test_parse_preserves_int():
    assert parse_benchmark_identifier(7) == 7


def test_parse_round_trips_uuid_string():
    u = uuid4()
    assert parse_benchmark_identifier(str(u)) == u


def test_parse_passes_through_live_uuid_object():
    u = uuid4()
    assert parse_benchmark_identifier(u) is u


def test_round_trip_int_and_uuid():
    u = uuid4()
    assert parse_benchmark_identifier(serialize_benchmark_identifier(u)) == u
    assert parse_benchmark_identifier(serialize_benchmark_identifier(7)) == 7
